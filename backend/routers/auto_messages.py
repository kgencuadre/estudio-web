"""Ajustes del saludo y el aviso de ausencia (solo el dueño)."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AutoReplyConfig
from backend.services import autoreply
from backend.services.auth import verify_admin_token

router = APIRouter(prefix="/api/admin/inbox/auto-messages", tags=["bandeja"], dependencies=[Depends(verify_admin_token)])

HOUR = r"^([01]\d|2[0-3]):[0-5]\d$"


class AutoMessages(BaseModel):
    greeting_enabled: bool
    greeting_text: str = Field(max_length=1000)
    away_enabled: bool
    away_text: str = Field(max_length=1000)
    open_time: str = Field(pattern=HOUR)
    close_time: str = Field(pattern=HOUR)
    weekdays: str = Field(pattern=r"^[1-7](,[1-7]){0,6}$")
    person_first: bool
    pause_minutes: int = Field(default=60, ge=0, le=1440)

    @field_validator("greeting_text", "away_text")
    @classmethod
    def written(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Escribe el texto del mensaje")
        return value.strip()

    @model_validator(mode="after")
    def closes_after_opening(self):
        if self.close_time <= self.open_time:
            raise ValueError("La hora de cierre debe ser posterior a la de apertura")
        return self


def _as_dict(cfg: AutoReplyConfig) -> dict:
    return {name: getattr(cfg, name) for name in AutoMessages.model_fields}


@router.get("")
def read(db: Session = Depends(get_db)):
    return _as_dict(autoreply.config(db))


@router.put("")
def save(payload: AutoMessages, db: Session = Depends(get_db)):
    cfg = db.merge(AutoReplyConfig(id=1, **payload.model_dump()))
    db.commit()
    return _as_dict(cfg)
