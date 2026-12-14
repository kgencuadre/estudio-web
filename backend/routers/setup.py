"""Rutas del asistente de primera vez."""
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.services import business, setup
from backend.services.auth import verify_admin_token
from backend.services.rubros import RubroError
from backend.validators import TimesList, WeekdaysList

router = APIRouter(prefix="/api/admin/setup", tags=["primer arranque"], dependencies=[Depends(verify_admin_token)])


def _text(limit: int, minimum: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=minimum, max_length=limit)]


class FirstService(BaseModel):
    name: _text(120, 1)
    price: float = Field(ge=0, le=1_000_000_000)


class SetupIn(BaseModel):
    rubro: _text(60, 1)
    studio_name: _text(120, 1)
    contact_phone: _text(80) = ""
    contact_email: _text(180) = ""
    address: _text(200) = ""
    booking_times: TimesList
    booking_weekdays: WeekdaysList
    service: FirstService | None = None


def _state(db: Session) -> dict:
    profile = business.profile(db)
    return {
        "pending": setup.pending(db),
        "rubro": profile.rubro,
        "studio_name": profile.name,
        "contact_phone": profile.contact_phone,
        "contact_email": profile.contact_email,
        "address": profile.address,
        "booking_times": profile.booking_times,
        "booking_weekdays": profile.booking_weekdays,
        "rubros": setup.options(),
    }


@router.get("")
def read_setup(db: Session = Depends(get_db)):
    return _state(db)


@router.put("")
def complete_setup(payload: SetupIn, db: Session = Depends(get_db)):
    data = payload.model_dump(exclude={"rubro", "service"})
    service = payload.service.model_dump() if payload.service else None
    try:
        setup.apply(db, payload.rubro, data, service)
    except RubroError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _state(db)
