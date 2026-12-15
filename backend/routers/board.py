"""Rutas del tablero de trabajo."""
import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import BoardCard, BoardColumn, BoardSubtask, Package
from backend.services import catalog
from backend.services.auth import verify_admin_token
from backend.services.board import (
    _resolve_client_links,
    apply_package_template,
    board_options,
    board_snapshot,
    move_card,
    next_card_position,
    next_column_position,
    serialize_card,
)

router = APIRouter(prefix="/api/board", tags=["tablero"], dependencies=[Depends(verify_admin_token)])

Priority = Literal["baja", "normal", "alta", "urgente"]


class ColumnCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    color: str = Field(default="", max_length=20)


class ColumnUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    color: str | None = Field(default=None, max_length=20)


class ColumnReorder(BaseModel):
    column_ids: list[int] = Field(min_length=1)


class CardCreate(BaseModel):
    column_id: int
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    assigned_to: str = Field(default="", max_length=120)
    priority: Priority = "normal"
    labels: list[str] = Field(default_factory=list)
    due_date: str = Field(default="", max_length=20)
    client_id: int | None = None
    conversation_id: int | None = None
    appointment_id: int | None = None
    order_id: int | None = None
    gallery_id: int | None = None
    package_id: int | None = None


class CardUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    assigned_to: str | None = Field(default=None, max_length=120)
    priority: Priority | None = None
    labels: list[str] | None = None
    due_date: str | None = Field(default=None, max_length=20)


class CardMove(BaseModel):
    column_id: int
    position: int | None = Field(default=None, ge=0)


class TemplateUpdate(BaseModel):
    tasks: list[str] = Field(default_factory=list)


class SubtaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class SubtaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    done: bool | None = None


class SubtaskReorder(BaseModel):
    subtask_ids: list[int] = Field(min_length=1)


@router.get("")
def get_board(db: Session = Depends(get_db)):
    return board_snapshot(db)


@router.get("/options")
def get_board_options(db: Session = Depends(get_db)):
    return board_options(db)


@router.post("/columns", status_code=201)
def create_column(body: ColumnCreate, db: Session = Depends(get_db)):
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "El nombre de la columna es obligatorio.")
    col = BoardColumn(name=name, color=body.color.strip(), position=next_column_position(db))
    db.add(col)
    db.commit()
    db.refresh(col)
    return {"id": col.id, "name": col.name, "color": col.color, "position": col.position, "cards": []}


@router.patch("/columns/{column_id}")
def update_column(column_id: int, body: ColumnUpdate, db: Session = Depends(get_db)):
    col = db.get(BoardColumn, column_id)
    if not col:
        raise HTTPException(404, "Columna no encontrada.")
    if body.name is not None:
        name = body.name.strip()
        if not name:
            raise HTTPException(422, "El nombre de la columna es obligatorio.")
        col.name = name
    if body.color is not None:
        col.color = body.color.strip()
    db.commit()
    db.refresh(col)
    return {"id": col.id, "name": col.name, "color": col.color, "position": col.position}


@router.delete("/columns/{column_id}")
def delete_column(column_id: int, db: Session = Depends(get_db)):
    col = db.get(BoardColumn, column_id)
    if not col:
        raise HTTPException(404, "Columna no encontrada.")
    if db.query(BoardCard).filter(BoardCard.column_id == column_id).count() > 0:
        raise HTTPException(400, "Mueve o elimina las tarjetas antes de borrar esta columna.")
    db.delete(col)
    db.commit()
    return {"ok": True}


@router.put("/columns/reorder")
def reorder_columns(body: ColumnReorder, db: Session = Depends(get_db)):
    columns = {c.id: c for c in db.query(BoardColumn).all()}
    seen: list[int] = []
    for cid in body.column_ids:
        if cid in columns and cid not in seen:
            seen.append(cid)
    for cid in columns:
        if cid not in seen:
            seen.append(cid)
    for idx, cid in enumerate(seen):
        columns[cid].position = idx
    db.commit()
    return {"ok": True}


@router.post("/cards", status_code=201)
def create_card(body: CardCreate, db: Session = Depends(get_db)):
    if not db.get(BoardColumn, body.column_id):
        raise HTTPException(404, "Columna no encontrada.")
    title = body.title.strip()
    if not title:
        raise HTTPException(422, "El título de la tarjeta es obligatorio.")
    conv_id, gal_id = _resolve_client_links(db, body.client_id)
    card = BoardCard(
        column_id=body.column_id,
        position=next_card_position(db, body.column_id),
        title=title,
        description=body.description.strip(),
        assigned_to=body.assigned_to.strip(),
        priority=body.priority,
        labels_json=json.dumps([lbl.strip() for lbl in body.labels if lbl.strip()], ensure_ascii=False),
        due_date=body.due_date.strip(),
        client_id=body.client_id,
        conversation_id=body.conversation_id or conv_id,
        appointment_id=body.appointment_id,
        order_id=body.order_id,
        gallery_id=body.gallery_id or gal_id,
        package_id=body.package_id,
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    apply_package_template(db, card)
    return serialize_card(card, db)


@router.patch("/cards/{card_id}")
def update_card(card_id: int, body: CardUpdate, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    if body.title is not None:
        title = body.title.strip()
        if not title:
            raise HTTPException(422, "El título de la tarjeta es obligatorio.")
        card.title = title
    if body.description is not None:
        card.description = body.description.strip()
    if body.assigned_to is not None:
        card.assigned_to = body.assigned_to.strip()
    if body.priority is not None:
        card.priority = body.priority
    if body.labels is not None:
        card.labels_json = json.dumps([lbl.strip() for lbl in body.labels if lbl.strip()], ensure_ascii=False)
    if body.due_date is not None:
        card.due_date = body.due_date.strip()
    db.commit()
    db.refresh(card)
    return serialize_card(card, db)


@router.delete("/cards/{card_id}")
def delete_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    db.delete(card)
    db.commit()
    return {"ok": True}


@router.post("/cards/{card_id}/move")
def move_board_card(card_id: int, body: CardMove, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    if not db.get(BoardColumn, body.column_id):
        raise HTTPException(404, "Columna destino no encontrada.")
    moved = move_card(db, card, body.column_id, body.position)
    return serialize_card(moved, db)


@router.get("/templates")
def list_templates(db: Session = Depends(get_db)):
    packages = db.query(Package).filter(Package.is_active == True).order_by(Package.id).all()
    return {
        "templates": [
            {"package_id": p.id, "name": p.name, "checklist_template": catalog.get_checklist_template(p)}
            for p in packages
        ]
    }


@router.put("/templates/{package_id}")
def save_template(package_id: int, body: TemplateUpdate, db: Session = Depends(get_db)):
    pkg = db.get(Package, package_id)
    if not pkg:
        raise HTTPException(404, "Servicio no encontrado.")
    tasks = catalog.set_checklist_template(db, pkg, body.tasks)
    return {"package_id": pkg.id, "name": pkg.name, "checklist_template": tasks}


@router.post("/cards/{card_id}/subtasks", status_code=201)
def add_subtask(card_id: int, body: SubtaskCreate, db: Session = Depends(get_db)):
    if not db.get(BoardCard, card_id):
        raise HTTPException(404, "Tarjeta no encontrada.")
    title = body.title.strip()
    if not title:
        raise HTTPException(422, "El título de la tarea es obligatorio.")
    top = db.query(func.max(BoardSubtask.position)).filter(BoardSubtask.card_id == card_id).scalar()
    pos = 0 if top is None else top + 1
    sub = BoardSubtask(card_id=card_id, title=title, done=False, position=pos)
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return {"id": sub.id, "title": sub.title, "done": sub.done, "position": sub.position}


@router.patch("/subtasks/{subtask_id}")
def update_subtask(subtask_id: int, body: SubtaskUpdate, db: Session = Depends(get_db)):
    sub = db.get(BoardSubtask, subtask_id)
    if not sub:
        raise HTTPException(404, "Subtarea no encontrada.")
    if body.title is not None:
        title = body.title.strip()
        if not title:
            raise HTTPException(422, "El título de la tarea es obligatorio.")
        sub.title = title
    if body.done is not None:
        sub.done = body.done
    db.commit()
    db.refresh(sub)
    return {"id": sub.id, "title": sub.title, "done": sub.done, "position": sub.position}


@router.put("/cards/{card_id}/subtasks/reorder")
def reorder_subtasks(card_id: int, body: SubtaskReorder, db: Session = Depends(get_db)):
    if not db.get(BoardCard, card_id):
        raise HTTPException(404, "Tarjeta no encontrada.")
    subs = {s.id: s for s in db.query(BoardSubtask).filter(BoardSubtask.card_id == card_id).all()}
    seen: list[int] = []
    for sid in body.subtask_ids:
        if sid in subs and sid not in seen:
            seen.append(sid)
    for sid in subs:
        if sid not in seen:
            seen.append(sid)
    for idx, sid in enumerate(seen):
        subs[sid].position = idx
    db.commit()
    return {"ok": True}


@router.delete("/subtasks/{subtask_id}")
def delete_subtask(subtask_id: int, db: Session = Depends(get_db)):
    sub = db.get(BoardSubtask, subtask_id)
    if not sub:
        raise HTTPException(404, "Subtarea no encontrada.")
    db.delete(sub)
    db.commit()
    return {"ok": True}
