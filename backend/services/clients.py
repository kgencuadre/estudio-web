"""Reglas de clientes que necesitan mirar la base."""
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.services import terms
from backend.errors import field_error
from backend.models import Client, Package


# Los últimos 8 dígitos identifican un teléfono aunque cambie el prefijo o el formato.
PHONE_KEY_DIGITS = 8


def phone_key(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    return digits[-PHONE_KEY_DIGITS:] if len(digits) >= PHONE_KEY_DIGITS else ""


def find_existing_client(db: Session, phone: str, email: str = "") -> Client | None:
    """El cliente más antiguo con ese teléfono o ese correo, escritos como sea."""
    key = phone_key(phone)
    if key:
        for client in db.query(Client).filter(Client.phone != "").order_by(Client.id):
            if phone_key(client.phone) == key:
                return client
    mail = (email or "").strip().lower()
    if not mail:
        return None
    return db.query(Client).filter(func.lower(Client.email) == mail).order_by(Client.id).first()


def duplicate_response(existing: Client) -> JSONResponse:
    return JSONResponse(status_code=409, content={
        "detail": f"Ya existe el cliente «{existing.name}» con ese teléfono o correo.",
        "existing_client_id": existing.id,
    })


def find_package(db: Session, package_id: int | None) -> Package | None:
    """El paquete pedido; si el número no existe, error en el campo."""
    if package_id is None:
        return None
    package = db.get(Package, package_id)
    if package is None:
        raise field_error("package_id", terms.fill("{ese|esa servicio} no existe"))
    return package


def check_payment(values: dict, current: Client | None = None) -> None:
    """Lo pagado no supera el total, salvo saldo a favor explícito.

    Un total 0 significa «sin total definido». Al editar solo se revisa si cambian los montos.
    """
    total = values.get("total_amount", current.total_amount if current else 0) or 0
    paid = values.get("amount_paid", current.amount_paid if current else 0) or 0
    if current and (total, paid) == (current.total_amount or 0, current.amount_paid or 0):
        return
    if total > 0 and paid > total and not values.get("allow_credit"):
        raise field_error("amount_paid", "no puede superar el total; sube el total o corrige el pago")
