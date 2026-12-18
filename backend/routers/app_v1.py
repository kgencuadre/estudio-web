"""API v1 para la app móvil Mensajero. Contrato: tests/contract/app_v1."""
import hmac
from datetime import datetime, timezone
from urllib.parse import quote

from pathlib import Path

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, WebSocket
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import AppDevice, Message, StaffUser
from backend.database import get_db
from backend.services import business
from backend.services.whatsapp_links import build_qr_svg
from backend.services.app_devices import find_active_device, register_device, touch_device
from backend.services import app_events, app_live, app_pairing, chat_media
from backend.services.auth import find_staff, verify_admin_token
from backend.services.rate_limit import check_rate_limit

API_VERSION = 1
SERVER_VERSION = "1.0.0"
HELLO_PER_MINUTE = 60
LOGIN_ATTEMPTS = 5  # los mismos que el panel
LOGIN_WINDOW_SECONDS = 300
DEVICE_NAME_MAX = 40  # el tope de la columna app_devices.name
BAD_CREDENTIALS = "Usuario o contraseña incorrectos"

PAIR_ATTEMPTS = 10
router = APIRouter(prefix="/api/app/v1", tags=["app móvil"])
# Solo el dueño: el equipo recibe 403 porque estas rutas no están en STAFF_ROUTES.
admin_router = APIRouter(prefix="/api/admin/app", tags=["app móvil"], dependencies=[Depends(verify_admin_token)])


@router.get("/hello")
def hello(request: Request, db: Session = Depends(get_db)):
    """Saludo sin sesión: sirve para comprobar que la dirección es de este servidor."""
    check_rate_limit(request, "app_v1_hello", max_requests=HELLO_PER_MINUTE)
    return {
        "api": API_VERSION,
        "server_version": SERVER_VERSION,
        "studio_name": business.profile(db).name,
        "features": [],
    }


def clean_device_name(value: str) -> str:
    value = " ".join(value.split())
    if not value:
        raise ValueError("el nombre del móvil no puede estar vacío")
    return value


class LoginRequest(BaseModel):
    username: str = Field("", max_length=120)  # vacío = el dueño
    password: str = Field(max_length=200)
    device_name: str = Field(max_length=DEVICE_NAME_MAX)

    _clean_name = field_validator("device_name")(clean_device_name)


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    """Entra desde el móvil con usuario y contraseña; devuelve el token una sola vez."""
    check_rate_limit(request, "login", max_requests=LOGIN_ATTEMPTS, window_seconds=LOGIN_WINDOW_SECONDS)
    if not settings.admin_password_is_safe:
        raise HTTPException(status_code=503, detail="El servidor no está listo: falta la contraseña del panel.")
    if payload.username.strip():
        user = find_staff(db, payload.username, payload.password)
        if user is None:
            raise HTTPException(status_code=401, detail=BAD_CREDENTIALS)
        staff_id, shown, role = user.id, user.name, "staff"
    else:
        same = hmac.compare_digest(payload.password.encode("utf-8"), settings.ADMIN_PASSWORD.encode("utf-8"))
        if not same:
            raise HTTPException(status_code=401, detail=BAD_CREDENTIALS)
        staff_id, shown, role = None, business.profile(db).name, "owner"
    device = register_device(db, payload.device_name, staff_id)
    response.headers["Cache-Control"] = "no-store"  # la respuesta lleva el token
    return {"device_token": device.token, "device_id": device.device_id, "user": shown, "role": role}


@admin_router.post("/pair")
def create_pair_code(request: Request):
    """Código de 6 cifras (10 min) y enlace para el QR del panel."""
    pair = app_pairing.create_code()
    base = (settings.PUBLIC_URL.strip() or str(request.base_url)).rstrip("/")
    link = f"mensajero://emparejar?u={quote(base, safe='')}&c={pair.code}"
    return {
        "code": pair.code,
        "expires_at": datetime.fromtimestamp(pair.expires_at, timezone.utc).isoformat().replace("+00:00", "Z"),
        "qr": link,
        "qr_svg": build_qr_svg(link),
    }


class PairRequest(BaseModel):
    code: str = Field(max_length=20)
    device_name: str = Field(max_length=DEVICE_NAME_MAX)

    _clean_name = field_validator("device_name")(clean_device_name)


@router.post("/pair")
def pair(payload: PairRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    """Canjea un código una sola vez por un token de dispositivo del dueño."""
    check_rate_limit(request, "pair", max_requests=PAIR_ATTEMPTS, window_seconds=LOGIN_WINDOW_SECONDS)
    try:
        redeemed = app_pairing.redeem_code(payload.code)
    except app_pairing.PairingLocked:
        raise HTTPException(status_code=429, detail="Demasiados intentos. Espera unos minutos e intenta nuevamente.")
    if not redeemed:
        raise HTTPException(status_code=401, detail="Código incorrecto o vencido")
    device = register_device(db, payload.device_name, None)
    response.headers["Cache-Control"] = "no-store"
    return {"device_token": device.token, "device_id": device.device_id, "user": business.profile(db).name, "role": "owner"}


def _iso(moment: datetime | None) -> str | None:
    if moment is None:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


@admin_router.get("/devices")
def list_devices(db: Session = Depends(get_db)):
    """Móviles con sesión viva, el más reciente primero. Nunca devuelve token ni endpoint de avisos."""
    rows = (
        db.query(AppDevice, StaffUser.name)
        .outerjoin(StaffUser, AppDevice.staff_user_id == StaffUser.id)
        .filter(AppDevice.revoked_at.is_(None))
        .order_by(AppDevice.created_at.desc(), AppDevice.id.desc())
        .all()
    )
    return [
        {
            "id": device.id,
            "name": device.name,
            "person": staff_name or "Dueño",
            "created_at": _iso(device.created_at),
            "last_seen_at": _iso(device.last_seen_at),
            "push_registered": bool(device.push_endpoint),
        }
        for device, staff_name in rows
    ]


@admin_router.delete("/devices/{device_id}")
def revoke_device(device_id: int, db: Session = Depends(get_db)):
    """Revoca el móvil: su token deja de valer en el acto."""
    device = db.get(AppDevice, device_id)
    if device is None or device.revoked_at is not None:
        raise HTTPException(status_code=404, detail="Ese móvil no existe o ya estaba revocado")
    device.revoked_at = datetime.now(timezone.utc)
    device.push_endpoint = ""
    db.commit()
    return {"ok": True}


@router.websocket("/events")
async def events(websocket: WebSocket):
    """Eventos en vivo. Sin credenciales en la URL: el primer mensaje trae el token (ver app_live)."""
    await app_live.handle(websocket)


def require_device(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> AppDevice:
    """Exige el token de un móvil vivo (el del panel no sirve en /api/app/v1)."""
    token = authorization.removeprefix("Bearer ").strip() if authorization and authorization.startswith("Bearer ") else ""
    device = find_active_device(db, token)
    if device is None or (device.staff_user_id is not None and db.get(StaffUser, device.staff_user_id) is None):
        raise HTTPException(status_code=401, detail="Acceso vencido: vuelve a entrar desde el móvil")
    touch_device(db, device)
    return device


@router.post("/logout")
def logout(db: Session = Depends(get_db), device: AppDevice = Depends(require_device)):
    """Cada móvil cierra su propia sesión (también el de una persona del equipo): su token deja de valer."""
    device.revoked_at = datetime.now(timezone.utc)
    device.push_endpoint = ""
    db.commit()
    return {"ok": True}


@router.get("/events/since")
def events_since(seq: int = Query(ge=0, le=app_events.MAX_SEQ), db: Session = Depends(get_db), _device: AppDevice = Depends(require_device)):
    """Eventos perdidos desde `seq` (máx. 1000) o `reset` si ya no se guardan."""
    return app_events.since(db, seq)


@router.get("/media/{message_id}")
def message_media(message_id: int, db: Session = Depends(get_db), _device: AppDevice = Depends(require_device)):
    """Adjunto de un mensaje, con `Range`. Solo sale de la carpeta de subidas del chat."""
    message = db.get(Message, message_id)
    if message is None or message.hidden or not message.attachment_url:
        raise HTTPException(status_code=404, detail="Ese mensaje no tiene archivo")
    path = chat_media.resolve_stored(message.attachment_url)
    if path is None:
        raise HTTPException(status_code=403, detail="Ese archivo no se puede abrir")
    if not path.is_file():
        raise HTTPException(status_code=404, detail="El archivo ya no está en el servidor")
    mime = (message.attachment_type or "").split(";")[0].strip().lower()
    headers = {"X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600"}
    if mime not in chat_media.INLINE_TYPES:
        return FileResponse(path, media_type="application/octet-stream", filename=path.name, headers=headers)
    return FileResponse(path, media_type=mime, headers=headers, content_disposition_type="inline")
