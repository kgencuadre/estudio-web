"""Bandeja única: tipos, estados y autores de un mensaje, y la forma de guardarlo."""
import asyncio
from contextlib import asynccontextmanager

from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.models import MESSAGE_KINDS, MESSAGE_SENDERS, MESSAGE_STATUSES, Conversation, Message

KINDS = MESSAGE_KINDS
STATUSES = MESSAGE_STATUSES
SENDERS = MESSAGE_SENDERS


def add_message(db: Session, conversation_id: int, *, role: str, content: str, **fields) -> Message:
    """Agrega el mensaje sin confirmar la transacción. Un id externo repetido devuelve el ya guardado."""
    for name, allowed in (("kind", KINDS), ("status", STATUSES), ("sender", SENDERS)):
        value = fields.get(name)
        if value is not None and value not in allowed:
            raise ValueError(f"Valor de {name} desconocido: {value}")
    external_id = fields.get("external_id", "")
    if external_id:
        existing = db.query(Message).filter(Message.external_id == external_id).first()
        if existing:
            return existing
    reply_to_id = fields.get("reply_to_id")
    if reply_to_id is not None:
        quoted = db.get(Message, reply_to_id)
        if quoted is None or quoted.conversation_id != conversation_id:
            raise ValueError("Solo se puede responder a un mensaje del mismo chat")
    message = Message(conversation_id=conversation_id, role=role, content=content, **fields)
    db.add(message)
    db.flush()
    return message


def check_not_blocked(conv: Conversation) -> None:
    """A un contacto bloqueado no se le escribe hasta desbloquearlo."""
    if conv.blocked:
        raise HTTPException(status_code=409, detail="Desbloquea este contacto para escribirle")


def own_send_id(conversation_id: int, client_id: str) -> str:
    """Identificador de un envío del panel, para que reintentarlo no lo duplique."""
    return f"app:{conversation_id}:{client_id}" if client_id else ""


_SEND_LOCKS: dict[str, list] = {}  # id de envío -> [candado, cuántos lo esperan o lo tienen]


@asynccontextmanager
async def one_send_at_a_time(external_id: str):
    """Dos envíos con el mismo id no corren a la vez: el segundo espera y ve el mensaje ya guardado.

    Vale dentro de un proceso; entre procesos el índice único de `external_id` evita el duplicado
    guardado (no el segundo aviso al canal)."""
    if not external_id:
        yield
        return
    entry = _SEND_LOCKS.setdefault(external_id, [asyncio.Lock(), 0])
    entry[1] += 1
    try:
        async with entry[0]:
            yield
    finally:
        entry[1] -= 1
        if entry[1] == 0:
            _SEND_LOCKS.pop(external_id, None)


def already_sent(db: Session, external_id: str) -> Message | None:
    return db.query(Message).filter(Message.external_id == external_id).first() if external_id else None


def reaches_meta(channel: str, session_key: str, phone: str) -> bool:
    """Chats que salen de verdad por WhatsApp o Instagram (no los del simulador ni la web)."""
    if channel == "whatsapp":
        return bool(phone) and not session_key.startswith("wa:sim:")
    return channel == "instagram" and session_key.startswith("ig:") and session_key.removeprefix("ig:").isdecimal()


PRIVATE_META = ("starred", "pinned")  # lo que el chat público no debe ver


def check_quote(db: Session, conversation_id: int, reply_to_id: int | None) -> None:
    """Se comprueba antes de enviar: después ya no habría cómo deshacerlo."""
    if reply_to_id is None:
        return
    quoted = db.get(Message, reply_to_id)
    if quoted is None or quoted.conversation_id != conversation_id:
        raise ValueError("Solo se puede responder a un mensaje del mismo chat")


def mark(message: Message, *, starred: bool | None = None, pinned: bool | None = None, reaction: str | None = None, hidden: bool | None = None) -> None:
    """Destaca, fija, reacciona (vacío la quita) o saca el mensaje de la bandeja."""
    changes = {"starred": starred, "pinned": pinned, "reaction": reaction}
    meta = {**(message.meta or {}), **{key: value for key, value in changes.items() if value is not None}}
    message.meta = {key: value for key, value in meta.items() if value not in ("", False)}
    if hidden is not None:
        message.hidden = hidden
