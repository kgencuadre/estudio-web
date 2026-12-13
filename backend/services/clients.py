"""Reglas de clientes que necesitan mirar la base."""
from sqlalchemy.orm import Session

from backend.errors import field_error
from backend.models import Client, Package


def find_package(db: Session, package_id: int | None) -> Package | None:
    """El paquete pedido; si el número no existe, error en el campo."""
    if package_id is None:
        return None
    package = db.get(Package, package_id)
    if package is None:
        raise field_error("package_id", "ese paquete no existe")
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
