"""Lógica de cotizaciones interactivas, cálculo de extras y aprobación atómica."""
from datetime import datetime, timezone
import json
import secrets

from fastapi import HTTPException
from sqlalchemy import Numeric, case, cast, func
from sqlalchemy.orm import Session

from backend.models import Client, Order
from backend.services import business, modules
from backend.services.board import ensure_card_for_order


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def parse_options(order: Order) -> list[dict]:
    try:
        raw = json.loads(order.options_json or "[]")
        return raw if isinstance(raw, list) else []
    except ValueError:
        return []


def charge_client(db: Session, client_id: int, amount: float) -> None:
    """El total del cliente sube al confirmar el pedido y baja si se cancela. Suma en la base, sin pisar otra suma."""
    total = func.round(cast(func.coalesce(Client.total_amount, 0) + amount, Numeric(18, 4)), 2)
    db.query(Client).filter(Client.id == client_id).update(
        {Client.total_amount: case((total < 0, 0), else_=total)},
        synchronize_session=False,
    )


def ensure_quote_token(db: Session, order: Order) -> str:
    if not order.public_token:
        order.public_token = secrets.token_urlsafe(24)
        db.commit()
        db.refresh(order)
    return order.public_token


def calculate_quote_totals(
    items: list[dict],
    options: list[dict],
    selected_option_ids: list[str],
    discount_amount: float = 0.0,
) -> tuple[float, list[dict], float]:
    base_total = round(sum(float(it.get("price", 0)) * int(it.get("quantity", 1)) for it in items), 2)
    selected_set = set(selected_option_ids)
    chosen_options = [opt for opt in options if str(opt.get("id")) in selected_set]
    extras_total = round(sum(float(opt.get("price", 0)) for opt in chosen_options), 2)
    subtotal = round(base_total + extras_total, 2)
    discount = round(min(max(discount_amount, 0.0), subtotal), 2)
    return round(subtotal - discount, 2), chosen_options, base_total


def public_quote_payload(db: Session, order: Order) -> dict:
    profile = business.profile(db)
    options = parse_options(order)
    base_total = round(sum(float(it.get("price", 0)) * int(it.get("quantity", 1)) for it in order.items), 2)
    return {
        "id": order.id,
        "token": order.public_token,
        "status": order.status,
        "business_name": profile.name,
        "currency": profile.currency,
        "client_name": order.client.name if order.client else "",
        "items": order.items,
        "options": options,
        "base_total": base_total,
        "total": order.total,
        "discount_amount": order.discount_amount or 0.0,
        "coupon_code": order.coupon_code or "",
        "notes": order.notes,
        "approved_at": order.approved_at,
        "created_at": order.created_at,
    }


def approve_quote(
    db: Session,
    token: str,
    selected_option_ids: list[str],
    coupon_code: str = "",
) -> dict:
    order = db.query(Order).filter(Order.public_token == token.strip()).first()
    if order is None:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if order.status != "cotizacion":
        raise HTTPException(status_code=409, detail="Esta cotización ya fue aprobada o cancelada.")

    options = parse_options(order)
    final_total, chosen_options, _ = calculate_quote_totals(
        order.items,
        options,
        selected_option_ids,
        discount_amount=0.0,
    )

    clean_coupon = coupon_code.strip().upper()
    discount = 0.0
    if clean_coupon:
        from backend.services.coupons import redeem_coupon
        customer_key = (order.client.phone or order.client.email or f"client:{order.client_id}") if order.client else ""
        _, discount = redeem_coupon(
            db,
            clean_coupon,
            final_total,
            customer_key=customer_key,
            client_id=order.client_id,
            order_id=order.id,
        )
        final_total = round(max(final_total - discount, 0.0), 2)

    extra_items = [
        {"package_id": None, "name": opt["name"], "price": float(opt["price"]), "quantity": 1, "is_extra": True}
        for opt in chosen_options
    ]
    updated_items = list(order.items) + extra_items
    now = utcnow()

    moved = (
        db.query(Order)
        .filter(Order.id == order.id, Order.status == "cotizacion")
        .update(
            {
                "status": "pedido",
                "items": updated_items,
                "total": final_total,
                "approved_at": now,
                "coupon_code": clean_coupon if discount > 0 else "",
                "discount_amount": discount,
            }
        )
    )
    if not moved:
        db.rollback()
        raise HTTPException(status_code=409, detail="Esta cotización ya fue aprobada o cancelada.")

    charge_client(db, order.client_id, final_total)
    db.commit()
    db.refresh(order)

    if modules.enabled(db).get("tablero"):
        ensure_card_for_order(db, order)

    return public_quote_payload(db, order)
