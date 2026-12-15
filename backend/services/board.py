"""Servicio del tablero visual de trabajo por columnas."""
import json
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from backend.models import BoardCard, BoardColumn
from backend.services import modules, terms


def ensure_columns(db: Session) -> list[BoardColumn]:
    """Si el tablero está vacío y activo, crea las columnas iniciales del rubro actual."""
    existing = db.query(BoardColumn).order_by(BoardColumn.position, BoardColumn.id).all()
    if existing or not modules.enabled(db)["tablero"]:
        return existing
    rubro = terms.current(db)
    names = rubro.board_columns if rubro else []
    created = [BoardColumn(name=name, position=idx) for idx, name in enumerate(names)]
    if created:
        db.add_all(created)
        db.commit()
        for col in created:
            db.refresh(col)
    return created


def serialize_card(card: BoardCard) -> dict:
    try:
        labels = json.loads(card.labels_json or "[]")
    except ValueError:
        labels = []
    subtasks = list(card.subtasks or [])
    comments = list(card.comments or [])
    return {
        "id": card.id,
        "column_id": card.column_id,
        "position": card.position,
        "title": card.title,
        "description": card.description,
        "assigned_to": card.assigned_to,
        "priority": card.priority,
        "labels": labels,
        "due_date": card.due_date,
        "client_id": card.client_id,
        "conversation_id": card.conversation_id,
        "appointment_id": card.appointment_id,
        "order_id": card.order_id,
        "gallery_id": card.gallery_id,
        "package_id": card.package_id,
        "subtasks_done": sum(1 for s in subtasks if s.done),
        "subtasks_total": len(subtasks),
        "comments_count": len(comments),
    }


def board_snapshot(db: Session) -> dict:
    ensure_columns(db)
    columns = (
        db.query(BoardColumn)
        .options(
            joinedload(BoardColumn.cards).joinedload(BoardCard.subtasks),
            joinedload(BoardColumn.cards).joinedload(BoardCard.comments),
        )
        .order_by(BoardColumn.position, BoardColumn.id)
        .all()
    )
    return {
        "columns": [
            {
                "id": col.id,
                "name": col.name,
                "color": col.color,
                "position": col.position,
                "cards": [
                    serialize_card(card)
                    for card in sorted(col.cards, key=lambda c: (c.position, c.id))
                ],
            }
            for col in columns
        ]
    }


def next_column_position(db: Session) -> int:
    top = db.query(func.max(BoardColumn.position)).scalar()
    return 0 if top is None else top + 1


def next_card_position(db: Session, column_id: int) -> int:
    top = db.query(func.max(BoardCard.position)).filter(BoardCard.column_id == column_id).scalar()
    return 0 if top is None else top + 1


def move_card(db: Session, card: BoardCard, target_column_id: int, position: int | None = None) -> BoardCard:
    source_column_id = card.column_id
    if source_column_id == target_column_id:
        siblings = (
            db.query(BoardCard)
            .filter(BoardCard.column_id == target_column_id, BoardCard.id != card.id)
            .order_by(BoardCard.position, BoardCard.id)
            .all()
        )
    else:
        old_siblings = (
            db.query(BoardCard)
            .filter(BoardCard.column_id == source_column_id, BoardCard.id != card.id)
            .order_by(BoardCard.position, BoardCard.id)
            .all()
        )
        for idx, item in enumerate(old_siblings):
            item.position = idx
        siblings = (
            db.query(BoardCard)
            .filter(BoardCard.column_id == target_column_id)
            .order_by(BoardCard.position, BoardCard.id)
            .all()
        )
        card.column_id = target_column_id

    insert_at = len(siblings) if position is None else max(0, min(position, len(siblings)))
    siblings.insert(insert_at, card)
    for idx, item in enumerate(siblings):
        item.position = idx
    db.commit()
    db.refresh(card)
    return card
