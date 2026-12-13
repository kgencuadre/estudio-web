import hashlib
import hmac
import time

from fastapi import Header, HTTPException, status

from backend.config import settings


SESSION_SECONDS = 7 * 24 * 60 * 60
OAUTH_STATE_SECONDS = 10 * 60
PHOTO_LINK_WINDOW = 24 * 60 * 60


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


def verify_admin_token(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Se requiere iniciar sesión como administrador",
        )
    token = authorization.removeprefix("Bearer ").strip()
    if not settings.admin_password_is_safe or not _is_valid_session(token):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido o expirado",
        )
    return token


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
