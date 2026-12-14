"""Bandeja única: tipos, estados y autores de un mensaje, y la forma de guardarlo."""
from sqlalchemy.orm import Session

from backend.models import MESSAGE_KINDS, MESSAGE_SENDERS, MESSAGE_STATUSES, Message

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


def own_send_id(conversation_id: int, client_id: str) -> str:
    """Identificador de un envío del panel, para que reintentarlo no lo duplique."""
    return f"app:{conversation_id}:{client_id}" if client_id else ""


def already_sent(db: Session, external_id: str) -> Message | None:
    return db.query(Message).filter(Message.external_id == external_id).first() if external_id else None


def reaches_meta(channel: str, session_key: str, phone: str) -> bool:
    """Chats que salen de verdad por WhatsApp o Instagram (no los del simulador ni la web)."""
    if channel == "whatsapp":
        return bool(phone) and not session_key.startswith("wa:sim:")
    return channel == "instagram" and session_key.startswith("ig:") and session_key.removeprefix("ig:").isdecimal()
