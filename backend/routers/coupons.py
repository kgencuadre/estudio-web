"""Rutas de cupones de descuento y referidos."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Client, Coupon, Referral
from backend.services.auth import verify_admin_token
from backend.services.coupons import ensure_referral_code, validate_coupon
from backend.services.rate_limit import check_rate_limit

admin_router = APIRouter(prefix="/api/admin", tags=["cupones"], dependencies=[Depends(verify_admin_token)])
public_router = APIRouter(prefix="/api/coupons", tags=["cupones-publicos"])


class CouponCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    discount_type: Literal["porcentaje", "fijo"] = "porcentaje"
    discount_value: float = Field(gt=0, allow_inf_nan=False)
    expires_at: str = Field(default="", max_length=20)
    max_uses: int = Field(default=0, ge=0, le=100000)
    is_active: bool = True


class CouponUpdate(BaseModel):
    is_active: bool | None = None
    max_uses: int | None = Field(default=None, ge=0, le=100000)
    expires_at: str | None = Field(default=None, max_length=20)


class ValidateIn(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    amount: float = Field(ge=0, allow_inf_nan=False)
    customer_key: str = Field(default="", max_length=160)


def _coupon_out(c: Coupon) -> dict:
    return {
        "id": c.id,
        "code": c.code,
        "discount_type": c.discount_type,
        "discount_value": c.discount_value,
        "expires_at": c.expires_at,
        "max_uses": c.max_uses,
        "uses_count": c.uses_count,
        "is_active": bool(c.is_active),
        "created_at": c.created_at,
    }


@admin_router.get("/coupons")
def list_coupons(db: Session = Depends(get_db)):
    return [_coupon_out(c) for c in db.query(Coupon).order_by(Coupon.id.desc()).all()]


@admin_router.post("/coupons", status_code=201)
def create_coupon(payload: CouponCreate, db: Session = Depends(get_db)):
    clean = payload.code.strip().upper()
    if db.query(Coupon).filter(Coupon.code == clean).first():
        raise HTTPException(status_code=409, detail="Ya existe un cupón con ese código.")
    if payload.discount_type == "porcentaje" and payload.discount_value > 100:
        raise HTTPException(status_code=422, detail="El porcentaje no puede superar 100 %.")
    row = Coupon(
        code=clean,
        discount_type=payload.discount_type,
        discount_value=round(float(payload.discount_value), 2),
        expires_at=payload.expires_at.strip(),
        max_uses=payload.max_uses,
        is_active=payload.is_active,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ya existe un cupón con ese código.")
    db.refresh(row)
    return _coupon_out(row)


@admin_router.patch("/coupons/{coupon_id}")
def update_coupon(coupon_id: int, payload: CouponUpdate, db: Session = Depends(get_db)):
    row = db.get(Coupon, coupon_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Cupón no encontrado")
    if payload.is_active is not None:
        row.is_active = payload.is_active
    if payload.max_uses is not None:
        row.max_uses = payload.max_uses
    if payload.expires_at is not None:
        row.expires_at = payload.expires_at.strip()
    db.commit()
    db.refresh(row)
    return _coupon_out(row)


@admin_router.delete("/coupons/{coupon_id}")
def delete_coupon(coupon_id: int, db: Session = Depends(get_db)):
    row = db.get(Coupon, coupon_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Cupón no encontrado")
    db.delete(row)
    db.commit()
    return {"ok": True}


@admin_router.get("/referrals")
def list_referrals(db: Session = Depends(get_db)):
    rows = db.query(Referral).order_by(Referral.id.desc()).all()
    clients_map = {c.id: c.name for c in db.query(Client).all()}
    return [
        {
            "id": r.id,
            "referrer_client_id": r.referrer_client_id,
            "referrer_name": clients_map.get(r.referrer_client_id, ""),
            "code": r.code,
            "referred_name": r.referred_name,
            "referred_contact": r.referred_contact,
            "booking_id": r.booking_id,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@admin_router.post("/clients/{client_id}/referral-link")
def create_client_referral_link(client_id: int, db: Session = Depends(get_db)):
    client = db.get(Client, client_id)
    if client is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    code = ensure_referral_code(db, client)
    return {"code": code, "url": f"/?ref={code}#reservar"}


@public_router.post("/validate")
def validate_public_coupon(payload: ValidateIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "coupon_validate", max_requests=30, window_seconds=60)
    coupon, discount = validate_coupon(db, payload.code, payload.amount, customer_key=payload.customer_key)
    final_amount = round(max(payload.amount - discount, 0.0), 2)
    return {
        "valid": True,
        "code": coupon.code,
        "discount_type": coupon.discount_type,
        "discount_value": coupon.discount_value,
        "discount_amount": discount,
        "final_amount": final_amount,
    }
