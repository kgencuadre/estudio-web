from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Conversation
from backend.schemas import ChatRequest, ChatResponse, ConversationOut
from backend.services.inbox import PRIVATE_META
from backend.services.agent import process_chat_message
from backend.services.message_buffer import buffer_and_process_web
from backend.services.rate_limit import check_rate_limit
from backend.services.chat_media import save_chat_image
from backend.services.chat_session import issue_token, session_key_for

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("/session")
def create_chat_session(request: Request):
    check_rate_limit(request, "web_chat_session", max_requests=10, window_seconds=60)
    return {"session_id": issue_token()}


@router.post("", response_model=ChatResponse)
async def web_chat(payload: ChatRequest, request: Request):
    check_rate_limit(request, "web_chat", max_requests=30, window_seconds=60)
    session_key = session_key_for(payload.session_id)
    reply, using_fallback = await buffer_and_process_web(
        session_key=session_key,
        user_message=payload.message.strip(),
        phone=payload.phone.strip(),
        client_name=payload.name.strip(),
    )
    return ChatResponse(session_id=payload.session_id, reply=reply, using_fallback=using_fallback)


@router.post("/{session_id}/image", response_model=ChatResponse)
async def web_chat_image(
    session_id: str,
    request: Request,
    image: UploadFile = File(...),
    phone: str = Form(default=""),
    db: Session = Depends(get_db),
):
    check_rate_limit(request, "web_chat_image", max_requests=8, window_seconds=60)
    session_key = session_key_for(session_id)
    image_url = await save_chat_image(image)
    reply, using_fallback = process_chat_message(
        db, channel="web", session_key=session_key,
        user_message="El cliente compartió una imagen.", phone=phone.strip(),
        attachment_url=image_url, attachment_type="image/webp",
    )
    return ChatResponse(session_id=session_id, reply=reply, using_fallback=using_fallback)


@router.get("/{session_id}", response_model=ConversationOut | None)
def get_web_chat_history(session_id: str, request: Request, db: Session = Depends(get_db)):
    # La pantalla consulta cada 3 segundos; el margen admite varias pestañas.
    check_rate_limit(request, "web_chat_history", max_requests=120, window_seconds=60)
    session_key = session_key_for(session_id)
    conv = db.query(Conversation).filter(Conversation.session_key == session_key).first()
    if conv is None:
        return None
    # Los nombres del equipo no salen al chat público.
    history = ConversationOut.model_validate(conv, from_attributes=True)
    messages = [
        m.model_copy(update={"author": "", "meta": {k: v for k, v in m.meta.items() if k not in PRIVATE_META}})
        for m in history.messages
    ]
    # Cómo organiza el equipo sus chats tampoco.
    private = {"pinned": False, "muted": False, "blocked": False, "marked_unread": False, "unread": 0}
    return history.model_copy(update={"messages": messages, **private})
