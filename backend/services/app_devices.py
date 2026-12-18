"""Móviles de la app Mensajero: crear su token y guardar solo el hash."""
import hashlib
import secrets
from dataclasses import dataclass
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from backend.models import AppDevice

SEEN_EVERY = timedelta(seconds=60)
logger = logging.getLogger(__name__)

TOKEN_BYTES = 32


def hash_token(token: str) -> str:
    """SHA-256 en hex (64 caracteres). El token es aleatorio y largo: no hace falta sal."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class NewDevice:
    device_id: int
    token: str  # solo existe aquí, en la respuesta de entrada


def register_device(db: Session, name: str, staff_user_id: int | None) -> NewDevice:
    token = secrets.token_urlsafe(TOKEN_BYTES)
    device = AppDevice(name=name, staff_user_id=staff_user_id, token_hash=hash_token(token))
    db.add(device)
    db.commit()
    return NewDevice(device_id=device.id, token=token)


def find_active_device(db: Session, token: str) -> AppDevice | None:
    """El móvil de este token, si existe y no está revocado."""
    if not token:
        return None
    return (
        db.query(AppDevice)
        .filter(AppDevice.token_hash == hash_token(token), AppDevice.revoked_at.is_(None))
        .first()
    )


def touch_device(db: Session, device: AppDevice) -> None:
    """Anota «visto por última vez» como mucho una vez por minuto."""
    now = datetime.now(timezone.utc)
    seen = device.last_seen_at
    if seen is not None:
        seen = seen if seen.tzinfo else seen.replace(tzinfo=timezone.utc)
        if now - seen < SEEN_EVERY:
            return
    try:
        device.last_seen_at = now
        db.commit()
    except Exception:
        db.rollback()  # anotar «visto» nunca debe tumbar la petición
        logger.warning("No se pudo anotar la última vez visto del móvil", exc_info=True)
