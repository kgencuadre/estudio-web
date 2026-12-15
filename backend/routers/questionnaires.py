"""Rutas para plantillas de cuestionarios y respuestas de clientes."""
import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import QuestionnaireResponse, QuestionnaireTemplate
from backend.services.auth import verify_admin_token
from backend.services.questionnaires import (
    create_questionnaire_link,
    serialize_response,
    serialize_template,
    submit_questionnaire,
)
from backend.services.rate_limit import check_rate_limit

admin_router = APIRouter(prefix="/api/admin", tags=["cuestionarios"], dependencies=[Depends(verify_admin_token)])
public_router = APIRouter(prefix="/api/questionnaires", tags=["cuestionarios-publicos"])


class FieldIn(BaseModel):
    key: str = Field(min_length=1, max_length=60)
    label: str = Field(min_length=1, max_length=160)
    type: Literal["text", "longtext", "number", "date", "select"] = "text"
    required: bool = False
    options: list[str] = Field(default_factory=list)


class TemplateCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    package_id: int | None = None
    description: str = Field(default="", max_length=1000)
    fields: list[FieldIn] = Field(min_length=1, max_length=30)
    is_active: bool = True


class QuestionnaireCreate(BaseModel):
    template_id: int
    client_id: int
    appointment_id: int | None = None
    board_card_id: int | None = None


class SubmitIn(BaseModel):
    answers: dict = Field(default_factory=dict)


@admin_router.get("/questionnaire-templates")
def list_templates(db: Session = Depends(get_db)):
    rows = db.query(QuestionnaireTemplate).order_by(QuestionnaireTemplate.id.desc()).all()
    return [serialize_template(t) for t in rows]


@admin_router.post("/questionnaire-templates", status_code=201)
def create_template(payload: TemplateCreate, db: Session = Depends(get_db)):
    tpl = QuestionnaireTemplate(
        name=payload.name.strip(),
        package_id=payload.package_id,
        description=payload.description.strip(),
        fields_json=json.dumps([f.model_dump() for f in payload.fields], ensure_ascii=False),
        is_active=payload.is_active,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return serialize_template(tpl)


@admin_router.delete("/questionnaire-templates/{template_id}")
def delete_template(template_id: int, db: Session = Depends(get_db)):
    tpl = db.get(QuestionnaireTemplate, template_id)
    if tpl is None:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    db.delete(tpl)
    db.commit()
    return {"ok": True}


@admin_router.get("/questionnaires")
def list_questionnaires(client_id: int | None = None, card_id: int | None = None, db: Session = Depends(get_db)):
    q = db.query(QuestionnaireResponse)
    if client_id is not None:
        q = q.filter(QuestionnaireResponse.client_id == client_id)
    if card_id is not None:
        q = q.filter(QuestionnaireResponse.board_card_id == card_id)
    return [serialize_response(db, r) for r in q.order_by(QuestionnaireResponse.id.desc()).all()]


@admin_router.post("/questionnaires", status_code=201)
def create_questionnaire(payload: QuestionnaireCreate, db: Session = Depends(get_db)):
    row = create_questionnaire_link(
        db,
        template_id=payload.template_id,
        client_id=payload.client_id,
        appointment_id=payload.appointment_id,
        board_card_id=payload.board_card_id,
    )
    return serialize_response(db, row)


@public_router.get("/{token}")
def get_public_questionnaire(token: str, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "questionnaire_view", max_requests=60, window_seconds=60)
    row = db.query(QuestionnaireResponse).filter(QuestionnaireResponse.token == token.strip()).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Cuestionario no encontrado")
    return serialize_response(db, row)


@public_router.post("/{token}/submit")
def submit_public_questionnaire(token: str, payload: SubmitIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "questionnaire_submit", max_requests=20, window_seconds=300)
    row = submit_questionnaire(db, token, payload.answers)
    return serialize_response(db, row)
