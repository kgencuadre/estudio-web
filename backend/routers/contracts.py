"""Rutas para plantillas de acuerdos y contratos con firma digital."""
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Client, Contract, ContractTemplate
from backend.services import business
from backend.services.auth import verify_admin_token
from backend.services.contracts import create_contract, render_contract_pdf, sign_contract, update_contract
from backend.services.rate_limit import check_rate_limit

admin_router = APIRouter(prefix="/api/admin", tags=["contratos"], dependencies=[Depends(verify_admin_token)])
public_router = APIRouter(prefix="/api/contracts", tags=["contratos-publicos"])


class TemplateCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    package_id: int | None = None
    body: str = Field(min_length=1, max_length=20000)
    is_active: bool = True


class TemplateUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    package_id: int | None = None
    body: str | None = Field(default=None, min_length=1, max_length=20000)
    is_active: bool | None = None


class ContractCreate(BaseModel):
    client_id: int
    template_id: int | None = None
    package_id: int | None = None
    title: str = Field(default="", max_length=200)
    body: str = Field(default="", max_length=20000)
    amount: float | None = Field(default=None, ge=0)
    event_date: str | None = Field(default=None, max_length=30)
    deliverables: str | None = Field(default=None, max_length=5000)
    status: str = "enviado"


class ContractUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    rendered_body: str | None = Field(default=None, max_length=20000)
    amount: float | None = Field(default=None, ge=0)
    event_date: str | None = Field(default=None, max_length=30)
    deliverables: str | None = Field(default=None, max_length=5000)
    status: str | None = None


class SignRequest(BaseModel):
    signer_name: str = Field(default="", max_length=160)
    signature_data: str = Field(default="", max_length=500000)


def _tpl_out(tpl: ContractTemplate) -> dict:
    return {
        "id": tpl.id,
        "name": tpl.name,
        "package_id": tpl.package_id,
        "body": tpl.body,
        "is_active": bool(tpl.is_active),
        "created_at": tpl.created_at,
        "updated_at": tpl.updated_at,
    }


def _contract_out(db: Session, c: Contract, include_signature: bool = True, include_ip: bool = True) -> dict:
    client = db.get(Client, c.client_id)
    profile = business.profile(db)
    data = {
        "id": c.id,
        "token": c.token,
        "template_id": c.template_id,
        "client_id": c.client_id,
        "client_name": client.name if client else "",
        "business_name": profile.name,
        "currency": profile.currency,
        "package_id": c.package_id,
        "title": c.title,
        "rendered_body": c.rendered_body,
        "amount": c.amount,
        "event_date": c.event_date,
        "deliverables": c.deliverables,
        "status": c.status,
        "signer_name": c.signer_name,
        "signed_at": c.signed_at,
        "content_hash": c.content_hash,
        "created_at": c.created_at,
        "sign_url": f"/contrato/{c.token}",
    }
    if include_signature:
        data["signature_data"] = c.signature_data
        if include_ip:
            data["signed_ip"] = c.signed_ip
    return data


@admin_router.get("/contract-templates")
def list_templates(db: Session = Depends(get_db)):
    rows = db.query(ContractTemplate).order_by(ContractTemplate.id.desc()).all()
    return [_tpl_out(t) for t in rows]


@admin_router.post("/contract-templates", status_code=201)
def create_template(payload: TemplateCreate, db: Session = Depends(get_db)):
    tpl = ContractTemplate(
        name=payload.name.strip(),
        package_id=payload.package_id,
        body=payload.body.strip(),
        is_active=payload.is_active,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return _tpl_out(tpl)


@admin_router.patch("/contract-templates/{template_id}")
def edit_template(template_id: int, payload: TemplateUpdate, db: Session = Depends(get_db)):
    tpl = db.get(ContractTemplate, template_id)
    if tpl is None:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    if payload.name is not None:
        tpl.name = payload.name.strip()
    if payload.package_id is not None:
        tpl.package_id = payload.package_id
    if payload.body is not None:
        tpl.body = payload.body.strip()
    if payload.is_active is not None:
        tpl.is_active = payload.is_active
    db.commit()
    db.refresh(tpl)
    return _tpl_out(tpl)


@admin_router.delete("/contract-templates/{template_id}")
def delete_template(template_id: int, db: Session = Depends(get_db)):
    tpl = db.get(ContractTemplate, template_id)
    if tpl is None:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    db.delete(tpl)
    db.commit()
    return {"ok": True}


@admin_router.get("/contracts")
def list_contracts(client_id: int | None = None, db: Session = Depends(get_db)):
    q = db.query(Contract)
    if client_id is not None:
        q = q.filter(Contract.client_id == client_id)
    return [_contract_out(db, c) for c in q.order_by(Contract.id.desc()).all()]


@admin_router.post("/contracts", status_code=201)
def create_admin_contract(payload: ContractCreate, db: Session = Depends(get_db)):
    c = create_contract(
        db,
        client_id=payload.client_id,
        template_id=payload.template_id,
        package_id=payload.package_id,
        title=payload.title,
        body=payload.body,
        amount=payload.amount,
        event_date=payload.event_date,
        deliverables=payload.deliverables,
        status=payload.status,
    )
    return _contract_out(db, c)


@admin_router.patch("/contracts/{contract_id}")
def patch_admin_contract(contract_id: int, payload: ContractUpdate, db: Session = Depends(get_db)):
    c = db.get(Contract, contract_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Acuerdo no encontrado")
    updated = update_contract(db, c, **payload.model_dump(exclude_unset=True))
    return _contract_out(db, updated)


@admin_router.get("/contracts/{contract_id}/pdf")
def download_admin_contract_pdf(contract_id: int, db: Session = Depends(get_db)):
    c = db.get(Contract, contract_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Acuerdo no encontrado")
    client = db.get(Client, c.client_id)
    profile = business.profile(db)
    pdf = render_contract_pdf(c, client.name if client else "", profile.name, profile.currency)
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="acuerdo-{c.id}.pdf"'},
    )


def _by_token(db: Session, token: str) -> Contract:
    c = db.query(Contract).filter(Contract.token == token.strip(), Contract.status != "borrador").first()
    if c is None:
        raise HTTPException(status_code=404, detail="Acuerdo no encontrado")
    return c


@public_router.get("/{token}")
def get_public_contract(token: str, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "contract_view", max_requests=60, window_seconds=60)
    c = _by_token(db, token)
    return _contract_out(db, c, include_signature=True, include_ip=False)


@public_router.post("/{token}/sign")
def sign_public_contract(token: str, payload: SignRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "contract_sign", max_requests=20, window_seconds=300)
    c = _by_token(db, token)
    ip = request.client.host if request.client else ""
    signed = sign_contract(db, c, signer_name=payload.signer_name, signature_data=payload.signature_data, ip=ip)
    return _contract_out(db, signed, include_signature=True, include_ip=False)


@public_router.get("/{token}/pdf")
def download_public_contract_pdf(token: str, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "contract_pdf", max_requests=30, window_seconds=60)
    c = _by_token(db, token)
    if c.status != "firmado":
        raise HTTPException(status_code=409, detail="El comprobante estará disponible cuando el acuerdo esté firmado.")
    client = db.get(Client, c.client_id)
    profile = business.profile(db)
    pdf = render_contract_pdf(c, client.name if client else "", profile.name, profile.currency)
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="acuerdo-{c.id}.pdf"'},
    )
