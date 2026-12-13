"""Sesiones del chat web: id aleatorio firmado por el servidor.

El navegador guarda «id.firma»; la base solo guarda el id. Sin la firma no se
puede leer ni escribir en una conversación.
"""
import hashlib
import hmac
import secrets

from fastapi import HTTPException

from backend.config import settings


def _signature(session_id: str) -> str:
    data = f"chat:{session_id}".encode()
    return hmac.new(settings.ADMIN_SECRET.encode(), data, hashlib.sha256).hexdigest()


def issue_token(session_id: str | None = None) -> str:
    session_id = session_id or secrets.token_urlsafe(24)
    return f"{session_id}.{_signature(session_id)}"


def session_key_for(token: str) -> str:
    """Clave de la conversación de una sesión válida; si no lo es, 404."""
    session_id, _, signature = token.strip().rpartition(".")
    if not session_id or not hmac.compare_digest(signature.encode(), _signature(session_id).encode()):
        raise HTTPException(status_code=404, detail="Sesión de chat no encontrada")
    return f"web:{session_id}"
