"""Respuestas rápidas de la bandeja."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Conversation, QuickReply
from backend.services import quick_replies
from backend.services.auth import verify_admin_token

router = APIRouter(prefix="/api/admin/inbox/quick-replies", tags=["bandeja"], dependencies=[Depends(verify_admin_token)])


def _found(db: Session, reply_id: int) -> QuickReply:
    reply = db.get(QuickReply, reply_id)
    if not reply:
        raise HTTPException(status_code=404, detail="Respuesta no encontrada")
    return reply


@router.get("")
def list_replies(conversation_id: int | None = None, db: Session = Depends(get_db)):
    values = {}
    if conversation_id is not None:
        conv = db.get(Conversation, conversation_id)
        if not conv:
            raise HTTPException(status_code=404, detail="Conversación no encontrada")
        values = quick_replies.variables(conv)
    return [quick_replies.as_dict(r, values) for r in db.query(QuickReply).order_by(QuickReply.shortcut).all()]


@router.post("")
async def create_reply(
    shortcut: str = Form(default=""),
    text: str = Form(default="", max_length=quick_replies.MAX_TEXT),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    reply = QuickReply(photo_url="")
    await quick_replies.save(db, reply, shortcut, text, file, False)
    return quick_replies.as_dict(reply)


@router.put("/{reply_id}")
async def update_reply(
    reply_id: int,
    shortcut: str = Form(default=""),
    text: str = Form(default="", max_length=quick_replies.MAX_TEXT),
    remove_photo: bool = Form(default=False),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    reply = _found(db, reply_id)
    await quick_replies.save(db, reply, shortcut, text, file, remove_photo)
    return quick_replies.as_dict(reply)


@router.delete("/{reply_id}")
def delete_reply(reply_id: int, db: Session = Depends(get_db)):
    reply = _found(db, reply_id)
    photo = reply.photo_url
    db.delete(reply)
    db.commit()
    quick_replies.delete_photo(photo)
    return {"ok": True}
