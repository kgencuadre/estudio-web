"""Equipo: las personas con acceso de atención. Solo el dueño las gestiona."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import StaffUser
from backend.services.auth import OWNER, verify_admin_token
from backend.services.password import hash_password

MIN_PASSWORD = 8

router = APIRouter(prefix="/api/admin", tags=["equipo"], dependencies=[Depends(verify_admin_token)])


class StaffIn(BaseModel):
    name: str = Field(max_length=40)
    password: str = Field(max_length=128)


class StaffOut(BaseModel):
    id: int
    name: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


@router.get("/team", response_model=list[StaffOut])
def list_team(db: Session = Depends(get_db)):
    return db.query(StaffUser).order_by(StaffUser.id).all()


@router.post("/team", response_model=StaffOut)
def add_member(payload: StaffIn, db: Session = Depends(get_db)):
    name = " ".join(payload.name.split())
    if not name:
        raise HTTPException(status_code=400, detail="Escribe el nombre de la persona")
    taken = {OWNER.casefold(), *(user.name.casefold() for user in db.query(StaffUser))}
    if name.casefold() in taken:
        raise HTTPException(status_code=400, detail="Ese nombre ya está en uso")
    if len(payload.password) < MIN_PASSWORD:
        raise HTTPException(status_code=400, detail=f"La contraseña debe tener al menos {MIN_PASSWORD} caracteres")
    user = StaffUser(name=name, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    return user


@router.delete("/team/{user_id}")
def remove_member(user_id: int, db: Session = Depends(get_db)):
    user = db.get(StaffUser, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    db.delete(user)
    db.commit()
    return {"ok": True}
