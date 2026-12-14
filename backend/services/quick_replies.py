"""Respuestas rápidas: atajo, variables y su foto."""
import re
from pathlib import Path

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import Conversation, QuickReply
from backend.services.agent import money
from backend.services.chat_media import save_chat_image

MAX_TEXT = 4000
_SHORTCUT = re.compile(r"[a-z0-9áéíóúüñ_-]{1,32}")


def clean_shortcut(value: str) -> str:
    shortcut = value.strip().lstrip("/").lower()
    if not _SHORTCUT.fullmatch(shortcut):
        raise HTTPException(status_code=422, detail="El atajo es una sola palabra de hasta 32 letras o números")
    return shortcut


def variables(conv: Conversation) -> dict[str, str]:
    """Lo que no se sabe no se incluye: la variable queda escrita para completarla a mano."""
    person = conv.client
    found = {"nombre": (person.name if person else "") or conv.contact_name or ""}
    if person and person.total_amount:
        found["precio"] = money(person.total_amount)
        found["saldo"] = money(max(person.total_amount - person.amount_paid, 0))
    return {key: value for key, value in found.items() if value}


def fill(text: str, values: dict[str, str]) -> str:
    return re.sub(r"\{(nombre|precio|saldo)\}", lambda match: values.get(match[1], match[0]), text)


def as_dict(reply: QuickReply, values: dict[str, str] | None = None) -> dict:
    return {
        "id": reply.id, "shortcut": reply.shortcut, "text": reply.text,
        "filled": fill(reply.text, values or {}), "photo_url": reply.photo_url,
    }


def delete_photo(url: str) -> None:
    if url:  # Al enviarla se sube una copia: esta solo la usa la respuesta guardada.
        (Path(settings.UPLOAD_DIR) / "chat" / url.rsplit("/", 1)[-1]).unlink(missing_ok=True)


async def save(db: Session, reply: QuickReply, shortcut: str, text: str, file: UploadFile | None, remove_photo: bool) -> None:
    shortcut, text = clean_shortcut(shortcut), text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Escribe el texto de la respuesta")
    taken = db.query(QuickReply.id).filter(QuickReply.shortcut == shortcut, QuickReply.id != reply.id).first()
    if taken:
        raise HTTPException(status_code=409, detail=f"Ya hay una respuesta con /{shortcut}")
    old = reply.photo_url or ""
    photo = await save_chat_image(file) if file else ("" if remove_photo else old)
    reply.shortcut, reply.text, reply.photo_url = shortcut, text, photo
    db.add(reply)
    db.commit()
    if photo != old:
        delete_photo(old)
