"""Servicios para cuestionarios previos al servicio y sus respuestas."""
from datetime import datetime, timezone
import json
import secrets

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.models import BoardCard, Client, QuestionnaireResponse, QuestionnaireTemplate
from backend.services import business


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _load_json(raw: str, fallback):
    try:
        parsed = json.loads(raw or "")
        return parsed if isinstance(parsed, type(fallback)) else fallback
    except ValueError:
        return fallback


def serialize_template(tpl: QuestionnaireTemplate) -> dict:
    return {
        "id": tpl.id,
        "name": tpl.name,
        "package_id": tpl.package_id,
        "description": tpl.description,
        "fields": _load_json(tpl.fields_json, []),
        "is_active": bool(tpl.is_active),
        "created_at": tpl.created_at,
    }


def serialize_response(db: Session, row: QuestionnaireResponse) -> dict:
    client = db.get(Client, row.client_id)
    profile = business.profile(db)
    return {
        "id": row.id,
        "token": row.token,
        "template_id": row.template_id,
        "client_id": row.client_id,
        "client_name": client.name if client else "",
        "business_name": profile.name,
        "appointment_id": row.appointment_id,
        "board_card_id": row.board_card_id,
        "title": row.title,
        "fields": _load_json(row.fields_snapshot_json, []),
        "answers": _load_json(row.answers_json, {}),
        "status": row.status,
        "submitted_at": row.submitted_at,
        "created_at": row.created_at,
        "url": f"/cuestionario/{row.token}",
    }


def create_questionnaire_link(
    db: Session,
    *,
    template_id: int,
    client_id: int,
    appointment_id: int | None = None,
    board_card_id: int | None = None,
) -> QuestionnaireResponse:
    tpl = db.get(QuestionnaireTemplate, template_id)
    if tpl is None:
        raise HTTPException(status_code=404, detail="Plantilla de cuestionario no encontrada")
    if db.get(Client, client_id) is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    existing = (
        db.query(QuestionnaireResponse)
        .filter(
            QuestionnaireResponse.client_id == client_id,
            QuestionnaireResponse.template_id == template_id,
            QuestionnaireResponse.appointment_id == appointment_id,
            QuestionnaireResponse.status == "pendiente",
        )
        .first()
    )
    if existing:
        if board_card_id and not existing.board_card_id:
            existing.board_card_id = board_card_id
            db.commit()
            db.refresh(existing)
        return existing

    row = QuestionnaireResponse(
        token=secrets.token_urlsafe(24),
        template_id=tpl.id,
        client_id=client_id,
        appointment_id=appointment_id,
        board_card_id=board_card_id,
        title=tpl.name,
        fields_snapshot_json=tpl.fields_json,
        answers_json="{}",
        status="pendiente",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def submit_questionnaire(db: Session, token: str, answers: dict) -> QuestionnaireResponse:
    row = db.query(QuestionnaireResponse).filter(QuestionnaireResponse.token == token.strip()).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Cuestionario no encontrado")
    if row.status == "respondido":
        raise HTTPException(status_code=409, detail="Este cuestionario ya fue enviado.")

    fields = _load_json(row.fields_snapshot_json, [])
    clean_answers: dict[str, str] = {}
    for field in fields:
        key = str(field.get("key", ""))
        label = str(field.get("label", key))
        val = answers.get(key, "")
        text_val = str(val).strip() if val is not None else ""
        if field.get("required") and not text_val:
            raise HTTPException(status_code=422, detail=f"Falta completar el campo obligatorio: {label}")
        if key:
            clean_answers[key] = text_val

    updated = (
        db.query(QuestionnaireResponse)
        .filter(QuestionnaireResponse.id == row.id, QuestionnaireResponse.status != "respondido")
        .update(
            {
                "answers_json": json.dumps(clean_answers, ensure_ascii=False),
                "status": "respondido",
                "submitted_at": utcnow(),
            }
        )
    )
    if not updated:
        db.rollback()
        raise HTTPException(status_code=409, detail="Este cuestionario ya fue enviado.")
    db.commit()
    db.refresh(row)
    return row


def list_for_card(db: Session, card: BoardCard) -> list[dict]:
    conditions = [QuestionnaireResponse.board_card_id == card.id]
    if card.client_id:
        conditions.append(QuestionnaireResponse.client_id == card.client_id)
    rows = (
        db.query(QuestionnaireResponse)
        .filter(or_(*conditions))
        .order_by(QuestionnaireResponse.id.desc())
        .all()
    )
    return [serialize_response(db, r) for r in rows]
