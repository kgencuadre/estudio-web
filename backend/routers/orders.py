"""Cotizaciones y pedidos de productos, cobrados en la cuenta del cliente."""
from datetime import datetime
import json
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.errors import field_error
from backend.models import Client, Order, Package
from backend.services.auth import verify_admin_token
from backend.services.board import ensure_card_for_order
from backend.services.orders import (
    approve_quote,
    charge_client,
    ensure_quote_token,
    parse_options,
    public_quote_payload,
)
from backend.services.rate_limit import check_rate_limit

router = APIRouter(prefix="/api/admin/orders", tags=["pedidos"], dependencies=[Depends(verify_admin_token)])
public_router = APIRouter(prefix="/api/quotes", tags=["cotizaciones-publicas"])

Status = Literal["cotizacion", "pedido", "entregado", "cancelado"]
# A qué estados se puede pasar desde cada uno.
NEXT: dict[str, tuple[str, ...]] = {
    "cotizacion": ("pedido", "cancelado"),
    "pedido": ("entregado", "cancelado"),
    "entregado": (),
    "cancelado": (),
}
# Estados cuyo total ya se le cobra al cliente.
BILLED = ("pedido", "entregado")


class ItemIn(BaseModel):
    package_id: int
    quantity: int = Field(ge=1, le=10_000)


class QuoteOptionIn(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=120)
    price: float = Field(ge=0, allow_inf_nan=False)


class OrderCreate(BaseModel):
    client_id: int
    items: list[ItemIn] = Field(min_length=1, max_length=50)
    options: list[QuoteOptionIn] = Field(default_factory=list, max_length=20)
    notes: str = Field(default="", max_length=2000)


class StatusChange(BaseModel):
    status: Status


class QuoteApproveIn(BaseModel):
    selected_option_ids: list[str] = Field(default_factory=list)
    coupon_code: str = Field(default="", max_length=40)


class OrderOut(BaseModel):
    id: int
    client_id: int
    client_name: str
    status: str
    items: list[dict]
    options: list[dict] = []
    total: float
    balance: float
    notes: str
    public_token: str | None = None
    approved_at: datetime | None = None
    coupon_code: str = ""
    discount_amount: float = 0.0
    created_at: datetime


def _out(order: Order) -> OrderOut:
    client = order.client
    return OrderOut(
        id=order.id,
        client_id=order.client_id,
        client_name=client.name,
        status=order.status,
        items=order.items,
        options=parse_options(order),
        total=order.total,
        notes=order.notes,
        public_token=order.public_token,
        approved_at=order.approved_at,
        coupon_code=order.coupon_code or "",
        discount_amount=order.discount_amount or 0.0,
        created_at=order.created_at,
        balance=max((client.total_amount or 0) - (client.amount_paid or 0), 0),
    )


def _item(db: Session, item: ItemIn) -> dict:
    package = db.get(Package, item.package_id)
    if package is None:
        raise field_error("items", "uno de los productos no existe")
    return {"package_id": package.id, "name": package.name, "price": package.price, "quantity": item.quantity}


@router.get("", response_model=list[OrderOut])
def list_orders(db: Session = Depends(get_db)):
    return [_out(order) for order in db.query(Order).order_by(Order.id.desc()).all()]


@router.post("", response_model=OrderOut)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)):
    if db.get(Client, payload.client_id) is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    items = [_item(db, item) for item in payload.items]
    total = round(sum(item["price"] * item["quantity"] for item in items), 2)
    options_data = [{"id": opt.id.strip(), "name": opt.name.strip(), "price": round(opt.price, 2)} for opt in payload.options]
    order = Order(
        client_id=payload.client_id,
        items=items,
        options_json=json.dumps(options_data, ensure_ascii=False),
        total=total,
        notes=payload.notes.strip(),
        public_token=secrets.token_urlsafe(24),
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return _out(order)


@router.post("/{order_id}/share")
def share_order(order_id: int, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    token = ensure_quote_token(db, order)
    return {"public_token": token, "url": f"/cotizacion/{token}"}


@router.patch("/{order_id}", response_model=OrderOut)
def change_status(order_id: int, payload: StatusChange, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if payload.status not in NEXT[order.status]:
        raise HTTPException(status_code=409, detail="Ese cambio de estado no se puede hacer.")
    change = (payload.status in BILLED) - (order.status in BILLED)
    # Solo cambia si sigue en el estado que se leyó: otra pantalla pudo adelantarse.
    moved = db.query(Order).filter(Order.id == order_id, Order.status == order.status).update({"status": payload.status})
    if not moved:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ese pedido ya cambió. Actualiza la lista.")
    if change:
        charge_client(db, order.client_id, change * order.total)
    db.commit()
    if payload.status == "pedido":
        db.refresh(order)
        ensure_card_for_order(db, order)
    return _out(order)


@public_router.get("/{token}")
def get_public_quote(token: str, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "quote_view", max_requests=60, window_seconds=60)
    order = db.query(Order).filter(Order.public_token == token.strip()).first()
    if order is None:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    return public_quote_payload(db, order)


@public_router.post("/{token}/approve")
def approve_public_quote(token: str, payload: QuoteApproveIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "quote_approve", max_requests=20, window_seconds=300)
    return approve_quote(db, token, payload.selected_option_ids, coupon_code=payload.coupon_code)
