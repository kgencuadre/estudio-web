import hashlib
import hmac
import time

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import StaffUser
from backend.services import app_devices
from backend.services.password import hash_password


SESSION_SECONDS = 7 * 24 * 60 * 60
OAUTH_STATE_SECONDS = 10 * 60
PHOTO_LINK_WINDOW = 24 * 60 * 60

OWNER = "Dueño"
# Lo único que abre un usuario de atención: lo que no esté aquí queda cerrado (ajustes, cobros, fichas).
STAFF_ROUTES = frozenset(
    (method, f"/api/admin{path}")
    for methods, path in (
        ("GET", "/conversations"),
        ("GET", "/inbox/changes"),
        ("GET", "/inbox/conversations/{conv_id}/messages"),
        ("POST", "/conversations/{conv_id}/reply"),
        ("POST", "/conversations/{conv_id}/reply-file"),
        ("GET", "/inbox/counts"),
        ("GET", "/inbox/search"),
        ("GET POST", "/inbox/quick-replies"),
        ("PUT DELETE", "/inbox/quick-replies/{reply_id}"),
        ("PATCH", "/inbox/conversations/{conv_id}"),
        ("PATCH", "/inbox/messages/{message_id}"),
        ("POST", "/inbox/messages/{message_id}/forward"),
        ("POST", "/conversations/{conv_id}/draft-reply"),
        ("PATCH", "/conversations/{conv_id}/toggle-ai"),
        ("PATCH", "/conversations/{conv_id}/rename"),
        ("PATCH", "/conversations/{conv_id}/archive"),
        ("PATCH", "/conversations/{conv_id}/star"),
        ("PATCH", "/conversations/{conv_id}/labels"),
        ("GET PUT", "/inbox/conversations/{conv_id}/care"),
        ("POST", "/inbox/conversations/{conv_id}/care/notes"),
        ("DELETE", "/inbox/conversations/{conv_id}/care/notes/{note_id}"),
        ("GET POST", "/appointments"),
        ("PATCH DELETE", "/appointments/{appt_id}"),
        ("GET", "/push/config"),
        ("POST DELETE", "/push/subscriptions"),
    )
    for method in methods.split()
) | frozenset(
    (method, f"/api/board{path}")
    for methods, path in (
        ("GET", ""),
        ("GET", "/options"),
        ("GET", "/deliveries"),
        ("PATCH", "/cards/{card_id}"),
        ("POST", "/cards/{card_id}/move"),
        ("POST", "/cards/{card_id}/subtasks"),
        ("PATCH", "/subtasks/{subtask_id}"),
        ("POST", "/cards/{card_id}/comments"),
        ("POST", "/cards/{card_id}/sync-favorites"),
        ("DELETE", "/comments/{comment_id}"),
        ("GET", "/attachments/{filename}"),
    )
    for method in methods.split()
)


def _sign_session(expires: int) -> str:
    msg = f"admin:{settings.ADMIN_PASSWORD}:{expires}".encode("utf-8")
    return hmac.new(settings.ADMIN_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def make_admin_token() -> str:
    expires = int(time.time()) + SESSION_SECONDS
    return f"{expires}.{_sign_session(expires)}"


def _is_valid_session(token: str) -> bool:
    expires, _, signature = token.partition(".")
    if not (expires.isascii() and expires.isdigit()) or int(expires) < time.time():
        return False
    return hmac.compare_digest(signature.encode("utf-8"), _sign_session(int(expires)).encode("utf-8"))


def _sign_staff(user: StaffUser, expires: int) -> str:
    # La firma depende de la clave guardada: al quitar al usuario, su sesión deja de servir.
    msg = f"staff:{user.id}:{user.password_hash}:{expires}".encode("utf-8")
    return hmac.new(settings.ADMIN_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def make_staff_token(user: StaffUser) -> str:
    expires = int(time.time()) + SESSION_SECONDS
    return f"{expires}.{user.id}.{_sign_staff(user, expires)}"


def _staff_of(token: str, db: Session) -> StaffUser | None:
    parts = token.split(".")
    if len(parts) != 3 or not all(part.isascii() and part.isdigit() for part in parts[:2]):
        return None
    expires, user_id = int(parts[0]), int(parts[1])
    user = db.get(StaffUser, user_id) if expires >= time.time() else None
    if user is None or not hmac.compare_digest(parts[2].encode("utf-8"), _sign_staff(user, expires).encode("utf-8")):
        return None
    return user


def find_staff(db: Session, name: str, password: str) -> StaffUser | None:
    wanted = " ".join(name.split()).casefold()
    user = next((u for u in db.query(StaffUser) if u.name.casefold() == wanted), None)
    if user is None:
        hash_password(password)  # mismo trabajo que con usuario real: el tiempo no delata quién existe
        return None
    salt = user.password_hash.partition("$")[0]
    ok = hmac.compare_digest(hash_password(password, salt).encode(), user.password_hash.encode())
    return user if ok else None


def _require_staff_route(request: Request) -> None:
    route = getattr(request.scope.get("route"), "path", "")
    if (request.method, route) not in STAFF_ROUTES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tu usuario es de atención: esto solo lo puede ver el dueño.",
        )


def _device_author(request: Request, db: Session, device) -> str | None:
    """Quién actúa con este móvil: el dueño, o la persona del equipo (limitada a STAFF_ROUTES)."""
    if device.staff_user_id is None:
        return OWNER
    person = db.get(StaffUser, device.staff_user_id)
    if person is None:
        return None
    _require_staff_route(request)
    return person.name


def verify_admin_token(
    request: Request, authorization: str | None = Header(default=None), db: Session = Depends(get_db)
) -> str:
    """Exige una sesión del panel. Deja en request.state.author quién es."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Se requiere iniciar sesión como administrador",
        )
    token = authorization.removeprefix("Bearer ").strip()
    if settings.admin_password_is_safe:
        if _is_valid_session(token):
            request.state.author = OWNER
            return token
        staff = _staff_of(token, db)
        if staff is not None:
            _require_staff_route(request)
            request.state.author = staff.name
            return token
        device = app_devices.find_active_device(db, token)
        if device is not None:
            author = _device_author(request, db, device)
            if author is not None:
                app_devices.touch_device(db, device)
                request.state.author = author
                return token
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token inválido o expirado",
    )


def verify_panel_token(token: str, db: Session) -> str | None:
    """Valida token de dueño o de equipo para conexiones WebSocket."""
    cleaned = (token or "").strip()
    if not cleaned or not settings.admin_password_is_safe:
        return None
    if _is_valid_session(cleaned):
        return OWNER
    staff = _staff_of(cleaned, db)
    return staff.name if staff is not None else None


def make_gallery_token(slug: str, pin: str) -> str:
    msg = f"gallery:{slug}:{pin}".encode("utf-8")
    key = settings.ADMIN_SECRET.encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def verify_gallery_token(slug: str, pin: str, token: str) -> bool:
    if not pin:
        return True
    if not token:
        return False
    expected = make_gallery_token(slug, pin)
    return hmac.compare_digest(token.strip(), expected)


def _signed(purpose: str, expires: int) -> str:
    msg = f"{purpose}:{expires}".encode("utf-8")
    signature = hmac.new(settings.ADMIN_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"{expires}.{signature}"


def _check_signed(purpose: str, token: str) -> bool:
    expires = token.partition(".")[0]
    if not (expires.isascii() and expires.isdigit()) or int(expires) < time.time():
        return False
    return hmac.compare_digest(token.encode("utf-8"), _signed(purpose, int(expires)).encode("utf-8"))


def make_oauth_state() -> str:
    return _signed("drive-oauth", int(time.time()) + OAUTH_STATE_SECONDS)


def verify_oauth_state(state: str) -> bool:
    return _check_signed("drive-oauth", state)


def _photo_purpose(photo_id: int, gallery) -> str:
    # Cambiar el PIN o la visibilidad de la galería invalida los enlaces ya entregados.
    return f"photo:{photo_id}:{gallery.slug}:{gallery.access_pin or ''}:{int(bool(gallery.is_public))}"


def make_photo_token(photo_id: int, gallery) -> str:
    # Vence al final del día siguiente; dentro de un día el enlace no cambia (sirve la caché).
    expires = (int(time.time()) // PHOTO_LINK_WINDOW + 2) * PHOTO_LINK_WINDOW
    return _signed(_photo_purpose(photo_id, gallery), expires)


def verify_photo_token(photo_id: int, gallery, token: str) -> bool:
    return _check_signed(_photo_purpose(photo_id, gallery), token)
