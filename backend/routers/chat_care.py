"""Ficha interna del chat: notas, persona a cargo, etapa de venta y seguimiento."""
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import SALES_STAGES, Conversation, ConversationCare, ConversationNote, StaffUser
from backend.services.auth import OWNER, verify_admin_token

router = APIRouter(prefix="/api/admin/inbox/conversations/{conv_id}/care", tags=["ficha interna"])


class CareIn(BaseModel):
    assigned_to: str = Field(default="", max_length=40)
    sales_stage: str = ""
    follow_up: str = ""
    follow_up_note: str = Field(default="", max_length=200)

    @field_validator("sales_stage")
    @classmethod
    def known_stage(cls, value: str) -> str:
        if value not in SALES_STAGES:
            raise ValueError("Etapa desconocida")
        return value

    @field_validator("follow_up")
    @classmethod
    def real_date(cls, value: str) -> str:
        return date.fromisoformat(value).isoformat() if value else ""


class NoteIn(BaseModel):
    text: str = Field(max_length=2000)

    @field_validator("text")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Escribe la nota")
        return value.strip()


class NoteOut(BaseModel):
    id: int
    text: str
    author: str
    created_at: datetime


class CareOut(BaseModel):
    assigned_to: str
    sales_stage: str
    follow_up: str
    follow_up_note: str
    notes: list[NoteOut]
    people: list[str]


def _chat(conv_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)) -> Conversation:
    conv = db.get(Conversation, conv_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Chat no encontrado")
    return conv


def _people(db: Session) -> list[str]:
    return [OWNER, *(user.name for user in db.query(StaffUser).order_by(StaffUser.id))]


def _out(db: Session, conv: Conversation) -> CareOut:
    care = conv.care
    return CareOut(
        assigned_to=conv.assigned_to,
        sales_stage=conv.sales_stage,
        follow_up=conv.follow_up,
        follow_up_note=care.follow_up_note if care else "",
        notes=[NoteOut.model_validate(note, from_attributes=True) for note in conv.notes],
        people=_people(db),
    )


@router.get("", response_model=CareOut)
def read_care(conv: Conversation = Depends(_chat), db: Session = Depends(get_db)):
    return _out(db, conv)


@router.put("", response_model=CareOut)
def save_care(payload: CareIn, conv: Conversation = Depends(_chat), db: Session = Depends(get_db)):
    if payload.assigned_to and payload.assigned_to not in _people(db):
        raise HTTPException(status_code=422, detail="Esa persona no está en el equipo")
    conv.care = db.merge(ConversationCare(conversation_id=conv.id, **payload.model_dump()))
    db.commit()
    return _out(db, conv)


@router.post("/notes", response_model=CareOut)
def add_note(payload: NoteIn, request: Request, conv: Conversation = Depends(_chat), db: Session = Depends(get_db)):
    conv.notes.append(ConversationNote(text=payload.text, author=request.state.author))
    db.commit()
    return _out(db, conv)


@router.delete("/notes/{note_id}", response_model=CareOut)
def delete_note(note_id: int, conv: Conversation = Depends(_chat), db: Session = Depends(get_db)):
    note = db.get(ConversationNote, note_id)
    if note is None or note.conversation_id != conv.id:
        raise HTTPException(status_code=404, detail="Nota no encontrada")
    conv.notes.remove(note)
    db.commit()
    return _out(db, conv)
