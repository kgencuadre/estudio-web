"""Bandeja: lista paginada, mensajes anteriores y aviso de cambios."""
import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import Conversation, Message
from backend.schemas import ConversationOut, MessageOut
from backend.services import inbox_live
from backend.services.auth import verify_admin_token

router = APIRouter(prefix="/api/admin", tags=["bandeja"])

PAGE_MESSAGES = 50
PAGE_CHATS = 100


def parse_labels(raw: str | None) -> list[str]:
    try:
        parsed = json.loads(raw or "[]")
        return [str(x) for x in parsed if str(x).strip()] if isinstance(parsed, list) else []
    except Exception:
        return []


def conversation_out(
    c: Conversation, messages: list[Message] | None = None, total: int | None = None
) -> ConversationOut:
    """El chat como lo ve el panel: con sus últimos mensajes, no con todos."""
    if messages is None:
        messages = c.messages[-PAGE_MESSAGES:]
        total = len(c.messages)
    return ConversationOut(
        id=c.id,
        channel=c.channel,
        session_key=c.session_key,
        phone=c.phone,
        contact_name=c.contact_name or "",
        client_id=c.client_id,
        client_name=c.client.name if c.client else None,
        ai_paused=bool(c.ai_paused),
        is_archived=bool(getattr(c, "is_archived", False)),
        is_starred=bool(getattr(c, "is_starred", False)),
        labels=parse_labels(getattr(c, "labels_json", "[]")),
        created_at=c.created_at,
        updated_at=c.updated_at,
        messages=messages,
        message_count=total or 0,
    )


def _last_messages(db: Session, ids: list[int]) -> tuple[dict[int, list[Message]], dict[int, int]]:
    """Los últimos mensajes y el total de cada chat, sin cargar el historial completo."""
    position = func.row_number().over(partition_by=Message.conversation_id, order_by=Message.id.desc())
    ranked = select(Message.id, position.label("position")).where(Message.conversation_id.in_(ids)).subquery()
    recent = select(ranked.c.id).where(ranked.c.position <= PAGE_MESSAGES)
    grouped: dict[int, list[Message]] = {}
    for message in db.query(Message).filter(Message.id.in_(recent)).order_by(Message.id):
        grouped[message.conversation_id] = [*grouped.get(message.conversation_id, []), message]
    totals = db.query(Message.conversation_id, func.count()).filter(Message.conversation_id.in_(ids))
    return grouped, dict(totals.group_by(Message.conversation_id).all())


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    limit: int = Query(PAGE_CHATS, ge=1, le=5000),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    convs = (
        db.query(Conversation).options(joinedload(Conversation.client))
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc()).limit(limit).all()
    )
    messages, totals = _last_messages(db, [c.id for c in convs])
    return [conversation_out(c, messages.get(c.id, []), totals.get(c.id, 0)) for c in convs]


@router.get("/inbox/conversations/{conv_id}/messages", response_model=list[MessageOut])
def older_messages(
    conv_id: int,
    before: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    query = db.query(Message).filter(Message.conversation_id == conv_id, Message.id < before)
    return list(reversed(query.order_by(Message.id.desc()).limit(PAGE_MESSAGES).all()))


@router.get("/inbox/changes")
def changes(_: str = Depends(verify_admin_token)):
    """El panel lo pregunta cada segundo y solo vuelve a pedir la lista si el cursor cambió."""
    return {"cursor": inbox_live.cursor()}
