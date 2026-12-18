"""Aviso de cambios en la bandeja. Vive en memoria: el servidor corre en un solo proceso."""
import uuid

from sqlalchemy import event
from sqlalchemy.orm import Session

from backend.models import Conversation, ConversationCare, Message, utcnow
from backend.services import app_events

_BOOT = uuid.uuid4().hex[:8]  # tras reiniciar, todo cursor antiguo queda vencido
_version = 0
_TOUCHED = "inbox_touched"


def cursor() -> str:
    return f"{_BOOT}:{_version}"


@event.listens_for(Session, "before_flush")
def _move_chat_up(session: Session, _context, _instances) -> None:
    """Un mensaje nuevo sube su chat en la lista (los de un bloqueado van ocultos y no)."""
    for item in list(session.new):
        if isinstance(item, Message) and item.conversation_id and not item.hidden:
            conversation = session.get(Conversation, item.conversation_id)
            if conversation is not None:
                conversation.updated_at = utcnow()


@event.listens_for(Session, "after_flush")
def _mark(session: Session, _context) -> None:
    changed = (*session.new, *session.dirty, *session.deleted)
    if any(isinstance(item, (Message, Conversation, ConversationCare)) for item in changed):
        session.info[_TOUCHED] = True
    app_events.collect(session)


@event.listens_for(Session, "before_commit")
def _record_app_events(session: Session) -> None:
    app_events.write_pending(session)


@event.listens_for(Session, "after_commit")
def _publish(session: Session) -> None:
    global _version
    app_events.published(session)
    if session.info.pop(_TOUCHED, False):
        _version += 1


@event.listens_for(Session, "after_rollback")
def _discard(session: Session) -> None:
    session.info.pop(_TOUCHED, None)
    app_events.discard(session)
