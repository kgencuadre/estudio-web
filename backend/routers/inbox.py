"""Bandeja: lista paginada, mensajes anteriores y aviso de cambios."""
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import Conversation, Message
from backend.schemas import ChatOrganizeRequest, ConversationOut, ForwardRequest, MessageMarkRequest, MessageOut
from backend.services import inbox, inbox_live, organize, search
from backend.services import handoff
from backend.services.auth import verify_admin_token
from backend.services.delivery import deliver_text
from backend.services.templates import window_status

router = APIRouter(prefix="/api/admin", tags=["bandeja"])

PAGE_MESSAGES = 50
MAX_PAGE_MESSAGES = 100
PAGE_CHATS = 100


def parse_labels(raw: str | None) -> list[str]:
    try:
        parsed = json.loads(raw or "[]")
        return [str(x) for x in parsed if str(x).strip()] if isinstance(parsed, list) else []
    except Exception:
        return []


def conversation_out(
    c: Conversation,
    messages: list[Message] | None = None,
    total: int | None = None,
    unread: int = 0,
    db: Session | None = None,
    last_user_at: object = None,
    has_last_user_hint: bool = False,
) -> ConversationOut:
    """El chat como lo ve el panel: con sus últimos mensajes, no con todos."""
    if messages is None:
        visible = [m for m in c.messages if not m.hidden]
        messages = visible[-PAGE_MESSAGES:]
        total = len(visible)
    if has_last_user_hint or db is not None:
        win = window_status(db, c, last_user_at=last_user_at, has_last_user_hint=has_last_user_hint)
    else:
        win = {"open": True, "seconds_left": None}
    return ConversationOut(
        id=c.id,
        channel=c.channel,
        session_key=c.session_key,
        phone=c.phone,
        contact_name=c.contact_name or "",
        client_id=c.client_id,
        client_name=c.client.name if c.client else None,
        ai_paused=c.ai_silent,
        ai_resume_at=c.resumes_at,
        needs_help=bool(c.needs_help),
        is_archived=bool(getattr(c, "is_archived", False)),
        is_starred=bool(getattr(c, "is_starred", False)),
        labels=parse_labels(getattr(c, "labels_json", "[]")),
        pinned=bool(c.pinned),
        muted=bool(c.muted),
        blocked=bool(c.blocked),
        marked_unread=bool(c.marked_unread),
        unread=unread,
        assigned_to=c.assigned_to,
        sales_stage=c.sales_stage,
        follow_up=c.follow_up,
        created_at=c.created_at,
        updated_at=c.updated_at,
        window_open=bool(win["open"]),
        window_seconds_left=win["seconds_left"],
        messages=messages,
        message_count=total or 0,
    )


def _last_messages(db: Session, ids: list[int]) -> tuple[dict[int, list[Message]], dict[int, int]]:
    """Los últimos mensajes y el total de cada chat, sin cargar el historial completo."""
    position = func.row_number().over(partition_by=Message.conversation_id, order_by=Message.id.desc())
    ranked = select(Message.id, position.label("position"))\
        .where(Message.conversation_id.in_(ids), Message.hidden.is_not(True)).subquery()
    recent = select(ranked.c.id).where(ranked.c.position <= PAGE_MESSAGES)
    grouped: dict[int, list[Message]] = {}
    for message in db.query(Message).filter(Message.id.in_(recent)).order_by(Message.id):
        grouped[message.conversation_id] = [*grouped.get(message.conversation_id, []), message]
    totals = db.query(Message.conversation_id, func.count())\
        .filter(Message.conversation_id.in_(ids), Message.hidden.is_not(True))
    return grouped, dict(totals.group_by(Message.conversation_id).all())


def _last_user_timestamps(db: Session, ids: list[int]) -> dict[int, object]:
    if not ids:
        return {}
    rows = (
        db.query(Message.conversation_id, func.max(Message.created_at))
        .filter(Message.conversation_id.in_(ids), Message.role == "user", Message.hidden.is_not(True))
        .group_by(Message.conversation_id)
        .all()
    )
    return dict(rows)


def _pinned_rank():
    return case((Conversation.pinned.is_(True), 1), else_=0)


def make_cursor(conv: Conversation) -> str:
    """Cursor opaco de la última fila: «fijada,hora,id»."""
    moment = conv.updated_at if conv.updated_at.tzinfo else conv.updated_at.replace(tzinfo=timezone.utc)
    return f"{1 if conv.pinned else 0},{moment.isoformat()},{conv.id}"


def parse_cursor(raw: str) -> tuple[int, datetime, int]:
    try:
        pinned, moment, conv_id = raw.split(",")
        when = datetime.fromisoformat(moment)
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        return (1 if int(pinned) else 0), when, int(conv_id)
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="El cursor «before» no es válido")


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    response: Response,
    limit: int = Query(PAGE_CHATS, ge=1, le=5000),
    before: str | None = Query(None, max_length=80),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    """Fijadas primero, luego por hora y id (estable aunque haya horas iguales).

    Con `before` (cursor de la última fila recibida) devuelve las siguientes. Si quedan más,
    la cabecera X-Next-Cursor trae el cursor de la última fila de esta página."""
    query = db.query(Conversation).options(joinedload(Conversation.client))
    if before:
        pinned, when, conv_id = parse_cursor(before)
        rank = _pinned_rank()
        query = query.filter(or_(
            rank < pinned,
            and_(rank == pinned, or_(
                Conversation.updated_at < when,
                and_(Conversation.updated_at == when, Conversation.id < conv_id),
            )),
        ))
    page = (
        query.order_by(_pinned_rank().desc(), Conversation.updated_at.desc(), Conversation.id.desc())
        .limit(limit + 1).all()
    )
    convs = page[:limit]
    if len(page) > limit:
        response.headers["X-Next-Cursor"] = make_cursor(convs[-1])
    ids = [c.id for c in convs]
    messages, totals = _last_messages(db, ids)
    unread = organize.unread_counts(db, ids)
    last_users = _last_user_timestamps(db, ids)
    return [
        conversation_out(
            c,
            messages.get(c.id, []),
            totals.get(c.id, 0),
            unread.get(c.id, 0),
            db=db,
            last_user_at=last_users.get(c.id),
            has_last_user_hint=True,
        )
        for c in convs
    ]


@router.get("/inbox/conversations/{conv_id}/messages", response_model=list[MessageOut])
def older_messages(
    conv_id: int,
    before: int = Query(..., ge=1),
    since: int | None = Query(None, ge=1),  # para saltar a un mensaje: todo desde él
    limit: int = Query(PAGE_MESSAGES, ge=1, le=MAX_PAGE_MESSAGES),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    query = db.query(Message).filter(Message.conversation_id == conv_id, Message.id < before, Message.hidden.is_not(True))
    if since is not None:
        return query.filter(Message.id >= since).order_by(Message.id).all()
    return list(reversed(query.order_by(Message.id.desc()).limit(limit).all()))


@router.get("/inbox/search")
def search_inbox(
    q: str = Query(..., max_length=100),
    conversation_id: int | None = None,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    text = q.strip()
    if len(text) < 2:
        raise HTTPException(status_code=422, detail="Escribe al menos dos letras")
    return search.search_messages(db, text, conversation_id)


def _found(db: Session, model: type, item_id: int, name: str):
    item = db.get(model, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail=f"{name} no encontrado")
    return item


@router.patch("/inbox/conversations/{conv_id}")
def organize_conversation(
    conv_id: int,
    payload: ChatOrganizeRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = _found(db, Conversation, conv_id, "Chat")
    organize.organize(db, conv, **payload.model_dump())
    db.commit()
    return {"ok": True}


@router.get("/inbox/counts")
def inbox_counts(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return organize.counts(db, parse_labels)


@router.patch("/inbox/messages/{message_id}", response_model=MessageOut)
def mark_message(
    message_id: int,
    payload: MessageMarkRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    message = _found(db, Message, message_id, "Mensaje")
    inbox.mark(message, **payload.model_dump())
    db.commit()
    return message


@router.post("/inbox/messages/{message_id}/forward")
async def forward_message(
    message_id: int,
    payload: ForwardRequest,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    source = _found(db, Message, message_id, "Mensaje")
    target = _found(db, Conversation, payload.conversation_id, "Chat")
    inbox.check_not_blocked(target)
    external_id = inbox.own_send_id(target.id, payload.client_id)
    if inbox.already_sent(db, external_id):
        return {"ok": True}
    if not source.attachment_url:
        await deliver_text(target, source.content)
    elif inbox.reaches_meta(target.channel, target.session_key, target.phone):
        raise HTTPException(status_code=501, detail="Los archivos por WhatsApp e Instagram todavía no están conectados")
    name = (source.meta or {}).get("name")
    inbox.add_message(
        db, target.id, role="assistant", content=source.content, author=request.state.author, external_id=external_id,
        attachment_url=source.attachment_url or "", attachment_type=source.attachment_type or "",
        meta={"forwarded": True, **({"name": name} if name else {})},
    )
    handoff.person_wrote(db, target)
    db.commit()
    return {"ok": True}


@router.get("/inbox/changes")
def changes(_: str = Depends(verify_admin_token)):
    """El panel lo pregunta cada segundo y solo vuelve a pedir la lista si el cursor cambió."""
    return {"cursor": inbox_live.cursor()}
