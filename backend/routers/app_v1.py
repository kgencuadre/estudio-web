"""API v1 para la app móvil Mensajero. Contrato: tests/contract/app_v1."""
import hmac

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.services import business
from backend.services.app_devices import register_device
from backend.services.auth import find_staff
from backend.services.rate_limit import check_rate_limit

API_VERSION = 1
SERVER_VERSION = "1.0.0"
HELLO_PER_MINUTE = 60
LOGIN_ATTEMPTS = 5  # los mismos que el panel
LOGIN_WINDOW_SECONDS = 300
DEVICE_NAME_MAX = 40  # el tope de la columna app_devices.name
BAD_CREDENTIALS = "Usuario o contraseña incorrectos"

router = APIRouter(prefix="/api/app/v1", tags=["app móvil"])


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


class LoginRequest(BaseModel):
    username: str = Field("", max_length=120)  # vacío = el dueño
    password: str = Field(max_length=200)
    device_name: str = Field(max_length=DEVICE_NAME_MAX)

    @field_validator("device_name")
    @classmethod
    def _name_not_blank(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("el nombre del móvil no puede estar vacío")
        return value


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
