"""Buscar texto en los mensajes, sin distinguir mayúsculas ni acentos."""
from sqlalchemy.orm import Session

from backend.models import Conversation, Message

MAX_RESULTS = 50
SNIPPET = 120
_BEFORE = 40  # lo que se muestra antes de la coincidencia
# Carácter por carácter, para que las posiciones coincidan con el texto original.
_PLAIN = str.maketrans("áàäâéèëêíìïîóòöôúùüûÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛ", "aaaaeeeeiiiioooouuuu" * 2)


def plain(text: str) -> str:
    return text.translate(_PLAIN).lower()


def _snippet(content: str, position: int) -> str:
    if len(content) <= SNIPPET:
        return content
    start = max(0, position - _BEFORE)
    piece = content[start:start + SNIPPET]
    return f"{'…' if start else ''}{piece}{'…' if start + SNIPPET < len(content) else ''}"


def search_messages(db: Session, text: str, conversation_id: int | None = None) -> list[dict]:
    """Lo más nuevo primero. Compara en Python: ni SQLite ni PostgreSQL ignoran acentos solos."""
    needle = plain(text)
    query = db.query(Message.id, Message.conversation_id, Message.content).filter(Message.hidden.is_not(True))
    if conversation_id is not None:
        query = query.filter(Message.conversation_id == conversation_id)
    found: dict[int, str] = {}
    for message_id, _, content in query.order_by(Message.id.desc()).yield_per(1000):
        position = plain(content or "").find(needle)
        if position >= 0:
            found[message_id] = _snippet(content, position)
            if len(found) == MAX_RESULTS:
                break
    rows = (
        db.query(Message, Conversation).join(Conversation, Conversation.id == Message.conversation_id)
        .filter(Message.id.in_(found)).order_by(Message.id.desc()).all()
    )
    return [
        {
            "message_id": message.id, "conversation_id": conv.id, "channel": conv.channel,
            "contact_name": (conv.client.name if conv.client else "") or conv.contact_name or conv.phone or "",
            "role": message.role, "content": found[message.id], "created_at": message.created_at,
        }
        for message, conv in rows
    ]
