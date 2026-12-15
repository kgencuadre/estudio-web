"""Servicios de validación, redención de cupones de descuento y enlaces de referidos."""
from datetime import date
import secrets

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.models import Client, Coupon, CouponUse, Referral


def _normalize_code(code: str) -> str:
    return (code or "").strip().upper()


def _normalize_key(raw: str) -> str:
    clean = (raw or "").strip().lower()
    if not clean:
        return ""
    if "@" not in clean:
        digits = "".join(ch for ch in clean if ch.isdigit())
        if len(digits) >= 6:
            return digits
    return clean


def normalize_customer_key(phone: str = "", email: str = "", name: str = "") -> str:
    return _normalize_key(phone) or _normalize_key(email) or _normalize_key(name)


def compute_discount(coupon: Coupon, amount: float) -> float:
    base = max(float(amount or 0.0), 0.0)
    if coupon.discount_type == "porcentaje":
        raw = base * (min(max(float(coupon.discount_value), 0.0), 100.0) / 100.0)
    else:
        raw = float(coupon.discount_value)
    return round(min(max(raw, 0.0), base), 2)


def validate_coupon(
    db: Session,
    code: str,
    amount: float,
    customer_key: str = "",
) -> tuple[Coupon, float]:
    clean = _normalize_code(code)
    if not clean:
        raise HTTPException(status_code=422, detail="Ingresa un código de cupón.")

    coupon = db.query(Coupon).filter(Coupon.code == clean).first()
    if coupon is None or not coupon.is_active:
        raise HTTPException(status_code=404, detail="Cupón no válido o inactivo.")

    today_iso = date.today().isoformat()
    if coupon.expires_at and coupon.expires_at < today_iso:
        raise HTTPException(status_code=400, detail="Este cupón ya venció.")

    if coupon.max_uses > 0 and coupon.uses_count >= coupon.max_uses:
        raise HTTPException(status_code=400, detail="Este cupón ya alcanzó su límite de usos.")

    clean_key = _normalize_key(customer_key)
    if clean_key:
        already_used = (
            db.query(CouponUse)
            .filter(CouponUse.coupon_id == coupon.id, CouponUse.customer_key == clean_key)
            .first()
        )
        if already_used:
            raise HTTPException(status_code=409, detail="Ya usaste este cupón anteriormente.")

    discount = compute_discount(coupon, amount)
    return coupon, discount


def redeem_coupon(
    db: Session,
    code: str,
    amount: float,
    *,
    customer_key: str = "",
    client_id: int | None = None,
    booking_id: int | None = None,
    order_id: int | None = None,
) -> tuple[Coupon, float]:
    coupon, discount = validate_coupon(db, code, amount, customer_key=customer_key)

    updated = (
        db.query(Coupon)
        .filter(
            Coupon.id == coupon.id,
            Coupon.is_active.is_(True),
            or_(Coupon.max_uses == 0, Coupon.uses_count < Coupon.max_uses),
        )
        .update({"uses_count": Coupon.uses_count + 1})
    )
    if not updated:
        db.rollback()
        raise HTTPException(status_code=409, detail="Este cupón ya se agotó.")

    use = CouponUse(
        coupon_id=coupon.id,
        client_id=client_id,
        booking_id=booking_id,
        order_id=order_id,
        customer_key=_normalize_key(customer_key),
        discount_amount=discount,
    )
    db.add(use)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ya usaste este cupón anteriormente.")
    return coupon, discount


def ensure_referral_code(db: Session, client: Client) -> str:
    if client.referral_code:
        return client.referral_code
    prefix = "".join(ch for ch in (client.name or "REF").upper() if ch.isalnum())[:4] or "REF"
    code = f"{prefix}-{secrets.token_hex(2).upper()}"
    while db.query(Client).filter(Client.referral_code == code).first():
        code = f"{prefix}-{secrets.token_hex(2).upper()}"
    client.referral_code = code
    db.commit()
    db.refresh(client)
    return code


def record_referral(
    db: Session,
    code: str,
    referred_name: str,
    referred_contact: str,
    booking_id: int | None = None,
) -> Referral | None:
    clean = _normalize_code(code)
    if not clean:
        return None
    referrer = db.query(Client).filter(Client.referral_code == clean).first()
    if referrer is None:
        return None
    row = Referral(
        referrer_client_id=referrer.id,
        code=clean,
        referred_name=(referred_name or "").strip()[:120],
        referred_contact=(referred_contact or "").strip()[:160],
        booking_id=booking_id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row
