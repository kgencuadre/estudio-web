"""Móviles de la app Mensajero: crear su token y guardar solo el hash."""
import hashlib
import secrets
from dataclasses import dataclass

from sqlalchemy.orm import Session

from backend.models import AppDevice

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
