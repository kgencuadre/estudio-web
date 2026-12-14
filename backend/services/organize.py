"""Organizar los chats: no leídos, fijar, silenciar, bloquear y sus contadores."""
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from backend.models import Conversation, Message

FLAGS = ("pinned", "muted", "blocked")


def unread_counts(db: Session, ids: list[int] | None = None) -> dict[int, int]:
    """Mensajes del cliente posteriores a lo último leído, por chat."""
    query = (
        db.query(Message.conversation_id, func.count())
        .join(Conversation, Conversation.id == Message.conversation_id)
        .filter(Message.role == "user", Message.hidden.is_not(True),
                Message.id > func.coalesce(Conversation.last_read_id, 0))
    )
    if ids is not None:
        query = query.filter(Message.conversation_id.in_(ids))
    return dict(query.group_by(Message.conversation_id).all())


def organize(
    db: Session, conv: Conversation, *, unread: bool | None = None, read_up_to: int | None = None,
    pinned: bool | None = None, muted: bool | None = None, blocked: bool | None = None,
) -> None:
    """Cambia cómo se ve el chat sin moverlo de sitio en la lista."""
    for name, value in zip(FLAGS, (pinned, muted, blocked)):
        if value is not None:
            setattr(conv, name, value)
    if unread is True:
        conv.marked_unread = True
    elif unread is False or read_up_to is not None:
        last = db.query(func.max(Message.id)).filter(Message.conversation_id == conv.id).scalar() or 0
        seen = last if read_up_to is None else min(read_up_to, last)
        conv.last_read_id = max(conv.last_read_id or 0, seen)
        conv.marked_unread = False
    keep_position(conv)


def keep_position(conv: Conversation) -> None:
    """Sin esto, guardar cualquier cambio movería el chat al principio (onupdate)."""
    flag_modified(conv, "updated_at")


def counts(db: Session, labels_of) -> dict:
    """Cuántos chats hay en cada estado; `unread` son los que piden atención."""
    pending = unread_counts(db)
    total = {"unread": 0, "pinned": 0, "muted": 0, "archived": 0, "blocked": 0}
    labels: dict[str, int] = {}
    rows = db.query(
        Conversation.id, Conversation.pinned, Conversation.muted, Conversation.is_archived,
        Conversation.blocked, Conversation.marked_unread, Conversation.labels_json,
    )
    for conv_id, pinned, muted, archived, blocked, marked, raw_labels in rows:
        total["pinned"] += bool(pinned)
        total["muted"] += bool(muted)
        total["archived"] += bool(archived)
        total["blocked"] += bool(blocked)
        total["unread"] += bool((marked or pending.get(conv_id)) and not (muted or archived or blocked))
        for label in labels_of(raw_labels):
            labels[label] = labels.get(label, 0) + 1
    return {**total, "labels": labels}
