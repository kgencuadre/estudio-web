"""Abonos de un cliente y su comprobante."""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import Client, Payment, SiteSettings
from backend.services.auth import verify_admin_token
from backend.services.receipts import money, render_receipt
from backend.validators import IsoDate

router = APIRouter(prefix="/api/admin", tags=["cobros"], dependencies=[Depends(verify_admin_token)])

METHOD_NAMES = {"efectivo": "Efectivo", "transferencia": "Transferencia", "tarjeta": "Tarjeta", "otro": "Otro"}


class PaymentCreate(BaseModel):
    amount: float = Field(gt=0, allow_inf_nan=False)
    paid_on: IsoDate = Field(min_length=10)
    method: Literal["efectivo", "transferencia", "tarjeta", "otro"]
    allow_credit: bool = False


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    amount: float
    paid_on: str
    method: str
    created_at: datetime


def _find_client(db: Session, client_id: int) -> Client:
    client = db.get(Client, client_id)
    if client is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return client


@router.get("/clients/{client_id}/payments", response_model=list[PaymentOut])
def list_payments(client_id: int, db: Session = Depends(get_db)):
    _find_client(db, client_id)
    return db.query(Payment).filter_by(client_id=client_id).order_by(Payment.paid_on.desc(), Payment.id.desc()).all()


@router.post("/clients/{client_id}/payments", response_model=PaymentOut)
def add_payment(client_id: int, payload: PaymentCreate, db: Session = Depends(get_db)):
    client = _find_client(db, client_id)
    total, paid = client.total_amount or 0, (client.amount_paid or 0) + payload.amount
    # Un total 0 significa «sin total definido»: no hay tope.
    if total > 0 and paid > total and not payload.allow_credit:
        return JSONResponse(status_code=409, content={
            "detail": f"Con este abono pagaría {money(paid - total, '$')} más que el total.",
            "needs_confirmation": True,
        })
    payment = Payment(client_id=client_id, **payload.model_dump(exclude={"allow_credit"}))
    db.add(payment)
    client.amount_paid = paid
    db.commit()
    db.refresh(payment)
    return payment


@router.get("/payments/{payment_id}/receipt")
def payment_receipt(payment_id: int, db: Session = Depends(get_db)):
    payment = db.get(Payment, payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="Abono no encontrado")
    client = _find_client(db, payment.client_id)
    site = db.get(SiteSettings, 1)
    currency = (site.currency if site else "") or "$"
    # Lo pagado hasta este abono: se descuentan los registrados después.
    later = sum(p.amount for p in client.payments if p.id > payment.id)
    paid = (client.amount_paid or 0) - later
    total = client.total_amount or 0
    rows = [
        ("Cliente", client.name[:30]),
        ("Servicio", (client.package_name or "—")[:30]),
        ("Fecha del abono", "/".join(reversed(payment.paid_on.split("-")))),
        ("Medio de pago", METHOD_NAMES.get(payment.method, payment.method)),
        ("Abono", money(payment.amount, currency)),
        ("Total", money(total, currency) if total else "—"),
        ("Pagado a la fecha", money(paid, currency)),
        ("Saldo", money(max(total - paid, 0), currency) if total else "—"),
    ]
    studio = (site.studio_name if site else "") or settings.STUDIO_NAME
    pdf = render_receipt(studio[:34], f"Comprobante de pago N.° {payment.id}", rows)
    return Response(pdf, media_type="application/pdf")
