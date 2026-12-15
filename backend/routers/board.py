"""Rutas del tablero de trabajo."""
import json
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import (
    Appointment,
    BoardCard,
    BoardColumn,
    BoardComment,
    BoardRule,
    BoardSubtask,
    Client,
    Conversation,
    Expense,
    Gallery,
    Order,
    Package,
    QuestionnaireResponse,
)
from backend.services import catalog, upload_safety
from backend.services.auth import OWNER, verify_admin_token
from backend.services.board import (
    _resolve_client_links,
    apply_package_template,
    board_deliveries,
    board_options,
    board_snapshot,
    list_rules,
    move_card,
    next_card_position,
    next_column_position,
    run_column_rules,
    serialize_card,
    sync_card_favorites,
    upsert_rule,
)

router = APIRouter(prefix="/api/board", tags=["tablero"], dependencies=[Depends(verify_admin_token)])

Priority = Literal["baja", "normal", "alta", "urgente"]


_LINK_MODELS = {
    "client_id": Client,
    "conversation_id": Conversation,
    "appointment_id": Appointment,
    "order_id": Order,
    "gallery_id": Gallery,
    "package_id": Package,
}


def _validate_links(db: Session, values: dict) -> None:
    """Rechaza con 422 un id relacionado que no exista (SQLite no aplica claves foráneas)."""
    for field, model in _LINK_MODELS.items():
        value = values.get(field)
        if value is not None and db.get(model, value) is None:
            raise HTTPException(422, f"El vínculo «{field}» apunta a algo que ya no existe.")


def _ensure_card_access(request: Request, card: BoardCard) -> None:
    author = getattr(request.state, "author", OWNER)
    if author != OWNER and card.assigned_to.strip().casefold() != author.strip().casefold():
        raise HTTPException(403, "Solo puedes actualizar tus tarjetas asignadas.")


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
    client_id: int | None = None
    package_id: int | None = None
    gallery_id: int | None = None


class CardMove(BaseModel):
    column_id: int
    position: int | None = Field(default=None, ge=0)
    confirm_rule: bool = False


class RuleUpdate(BaseModel):
    enabled: bool = False
    notify_client: bool = False
    require_confirm: bool = True
    client_message: str = "Hola {name}, tu trabajo «{title}» pasó a {column}."
    notify_assignee: bool = False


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
def get_board(
    assigned_to: str = "",
    label: str = "",
    priority: str = "",
    overdue: bool = False,
    db: Session = Depends(get_db),
):
    return board_snapshot(db, assigned_to=assigned_to, label=label, priority=priority, overdue=overdue)


@router.get("/deliveries")
def get_board_deliveries(
    scope: Literal["week", "month"] = "week",
    assigned_to: str = "",
    label: str = "",
    priority: str = "",
    overdue: bool = False,
    db: Session = Depends(get_db),
):
    return board_deliveries(db, scope=scope, assigned_to=assigned_to, label=label, priority=priority, overdue=overdue)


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
    db.query(BoardRule).filter(BoardRule.column_id == column_id).delete(synchronize_session=False)
    db.query(BoardCard).filter(BoardCard.last_notified_column_id == column_id).update(
        {BoardCard.last_notified_column_id: None}, synchronize_session=False
    )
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
    _validate_links(db, body.model_dump())
    for field, model_field in (("appointment_id", BoardCard.appointment_id), ("order_id", BoardCard.order_id)):
        linked = getattr(body, field)
        if linked is not None:
            existing = db.query(BoardCard).filter(model_field == linked).first()
            if existing:
                return serialize_card(existing, db)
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
def update_card(card_id: int, body: CardUpdate, request: Request, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    _ensure_card_access(request, card)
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
    _validate_links(db, body.model_dump(include=body.model_fields_set))
    if "client_id" in body.model_fields_set:
        card.client_id = body.client_id
        conv_id, gal_id = _resolve_client_links(db, body.client_id)
        card.conversation_id = conv_id
        if "gallery_id" not in body.model_fields_set and card.gallery_id is None:
            card.gallery_id = gal_id
    if "gallery_id" in body.model_fields_set:
        card.gallery_id = body.gallery_id
    if "package_id" in body.model_fields_set:
        card.package_id = body.package_id
    db.commit()
    db.refresh(card)
    if "package_id" in body.model_fields_set and body.package_id and not card.subtasks:
        apply_package_template(db, card)
    return serialize_card(card, db)


@router.post("/cards/{card_id}/sync-favorites")
def sync_favorites(card_id: int, request: Request, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    _ensure_card_access(request, card)
    comment = sync_card_favorites(db, card)
    if comment is None:
        raise HTTPException(404, "Esta tarjeta no tiene galería vinculada.")
    return {
        "id": comment.id,
        "author": comment.author,
        "text": comment.text,
        "attachment_url": comment.attachment_url,
        "attachment_name": comment.attachment_name,
        "created_at": comment.created_at.isoformat() if comment.created_at else "",
    }


@router.delete("/cards/{card_id}")
def delete_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    # SQLite no aplica ON DELETE SET NULL: se suelta a mano para no dejar ids huérfanos reutilizables.
    for model in (QuestionnaireResponse, Expense):
        db.query(model).filter(model.board_card_id == card_id).update(
            {model.board_card_id: None}, synchronize_session=False
        )
    db.delete(card)
    db.commit()
    return {"ok": True}


@router.post("/cards/{card_id}/move")
def move_board_card(card_id: int, body: CardMove, request: Request, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    _ensure_card_access(request, card)
    target_col = db.get(BoardColumn, body.column_id)
    if not target_col:
        raise HTTPException(404, "Columna destino no encontrada.")
    source_column_id = card.column_id
    moved = move_card(db, card, body.column_id, body.position)
    rule_result = run_column_rules(
        db,
        moved,
        target_col,
        source_column_id=source_column_id,
        confirm_client=body.confirm_rule,
    )
    return {**serialize_card(moved, db), "rule_result": rule_result}


@router.get("/rules")
def get_rules(db: Session = Depends(get_db)):
    return {"rules": list_rules(db)}


@router.put("/columns/{column_id}/rule")
def save_rule(column_id: int, body: RuleUpdate, db: Session = Depends(get_db)):
    if not db.get(BoardColumn, column_id):
        raise HTTPException(404, "Columna no encontrada.")
    return upsert_rule(
        db,
        column_id,
        enabled=body.enabled,
        notify_client=body.notify_client,
        require_confirm=body.require_confirm,
        client_message=body.client_message,
        notify_assignee=body.notify_assignee,
    )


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
def add_subtask(card_id: int, body: SubtaskCreate, request: Request, db: Session = Depends(get_db)):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    _ensure_card_access(request, card)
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
def update_subtask(subtask_id: int, body: SubtaskUpdate, request: Request, db: Session = Depends(get_db)):
    sub = db.get(BoardSubtask, subtask_id)
    if not sub:
        raise HTTPException(404, "Subtarea no encontrada.")
    card = db.get(BoardCard, sub.card_id)
    if card:
        _ensure_card_access(request, card)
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


@router.post("/cards/{card_id}/comments", status_code=201)
def add_comment(
    card_id: int,
    request: Request,
    text: str = Form(default=""),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    card = db.get(BoardCard, card_id)
    if not card:
        raise HTTPException(404, "Tarjeta no encontrada.")
    _ensure_card_access(request, card)
    clean_text = text.strip()
    if not clean_text and file is None:
        raise HTTPException(422, "Escribe un comentario o adjunta un archivo.")

    attachment_url = ""
    attachment_name = ""
    if file is not None and (file.filename or file.size):
        safe = upload_safety.check_upload(file)
        board_dir = Path(settings.UPLOAD_DIR) / "board"
        board_dir.mkdir(parents=True, exist_ok=True)
        stored_name = f"{card_id}_{uuid4().hex}{safe.extension}"
        (board_dir / stored_name).write_bytes(safe.data)
        attachment_url = f"/api/board/attachments/{stored_name}"
        attachment_name = safe.name

    author = getattr(request.state, "author", OWNER)
    comment = BoardComment(
        card_id=card_id,
        author=author,
        text=clean_text or f"Adjunto: {attachment_name}",
        attachment_url=attachment_url,
        attachment_name=attachment_name,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "author": comment.author,
        "text": comment.text,
        "attachment_url": comment.attachment_url,
        "attachment_name": comment.attachment_name,
        "created_at": comment.created_at.isoformat() if comment.created_at else "",
    }


@router.get("/attachments/{filename}")
def get_attachment(filename: str):
    safe_name = Path(filename).name
    path = Path(settings.UPLOAD_DIR) / "board" / safe_name
    if not path.is_file():
        raise HTTPException(404, "Archivo no encontrado.")
    return FileResponse(path, filename=safe_name)


class CommentUpdate(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


@router.patch("/comments/{comment_id}")
def update_comment(comment_id: int, body: CommentUpdate, request: Request, db: Session = Depends(get_db)):
    comment = db.get(BoardComment, comment_id)
    if not comment:
        raise HTTPException(404, "Comentario no encontrado.")
    card = db.get(BoardCard, comment.card_id)
    if card:
        _ensure_card_access(request, card)
    clean_text = body.text.strip()
    if not clean_text:
        raise HTTPException(422, "La nota no puede quedar vacía.")
    comment.text = clean_text
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "author": comment.author,
        "text": comment.text,
        "attachment_url": comment.attachment_url,
        "attachment_name": comment.attachment_name,
        "created_at": comment.created_at.isoformat() if comment.created_at else "",
    }


@router.delete("/comments/{comment_id}")
def delete_comment(comment_id: int, request: Request, db: Session = Depends(get_db)):
    comment = db.get(BoardComment, comment_id)
    if not comment:
        raise HTTPException(404, "Comentario no encontrado.")
    card = db.get(BoardCard, comment.card_id)
    if card:
        _ensure_card_access(request, card)
    if comment.attachment_url:
        name = Path(comment.attachment_url).name
        (Path(settings.UPLOAD_DIR) / "board" / name).unlink(missing_ok=True)
    db.delete(comment)
    db.commit()
    return {"ok": True}
