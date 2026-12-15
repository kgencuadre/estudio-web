"""Cotizaciones y pedidos de productos, cobrados en la cuenta del cliente."""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Numeric, case, cast, func
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.errors import field_error
from backend.models import Client, Order, Package
from backend.services.auth import verify_admin_token
from backend.services.board import ensure_card_for_order

router = APIRouter(prefix="/api/admin/orders", tags=["pedidos"], dependencies=[Depends(verify_admin_token)])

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


class OrderCreate(BaseModel):
    client_id: int
    items: list[ItemIn] = Field(min_length=1, max_length=50)
    notes: str = Field(default="", max_length=2000)


class StatusChange(BaseModel):
    status: Status


class OrderOut(BaseModel):
    id: int
    client_id: int
    client_name: str
    status: str
    items: list[dict]
    total: float
    balance: float
    notes: str
    created_at: datetime


def _out(order: Order) -> OrderOut:
    client = order.client
    return OrderOut(
        id=order.id, client_id=order.client_id, client_name=client.name, status=order.status,
        items=order.items, total=order.total, notes=order.notes, created_at=order.created_at,
        balance=max((client.total_amount or 0) - (client.amount_paid or 0), 0),
    )


def _item(db: Session, item: ItemIn) -> dict:
    package = db.get(Package, item.package_id)
    if package is None:
        raise field_error("items", "uno de los productos no existe")
    return {"package_id": package.id, "name": package.name, "price": package.price, "quantity": item.quantity}


def _charge(db: Session, client_id: int, amount: float) -> None:
    """El total del cliente sube al confirmar el pedido y baja si se cancela. Suma en la base, sin pisar otra suma."""
    total = func.round(cast(func.coalesce(Client.total_amount, 0) + amount, Numeric(18, 4)), 2)
    db.query(Client).filter(Client.id == client_id).update(
        {Client.total_amount: case((total < 0, 0), else_=total)}, synchronize_session=False)


@router.get("", response_model=list[OrderOut])
def list_orders(db: Session = Depends(get_db)):
    return [_out(order) for order in db.query(Order).order_by(Order.id.desc()).all()]


@router.post("", response_model=OrderOut)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)):
    if db.get(Client, payload.client_id) is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    items = [_item(db, item) for item in payload.items]
    total = round(sum(item["price"] * item["quantity"] for item in items), 2)
    order = Order(client_id=payload.client_id, items=items, total=total, notes=payload.notes.strip())
    db.add(order)
    db.commit()
    return _out(order)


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
        _charge(db, order.client_id, change * order.total)
    db.commit()
    if payload.status == "pedido":
        db.refresh(order)
        ensure_card_for_order(db, order)
    return _out(order)
