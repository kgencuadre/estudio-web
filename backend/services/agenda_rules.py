"""Reglas de la agenda que dependen de lo ya guardado."""
from backend.errors import field_error
from backend.validators import not_past


def check_new_date(changes: dict, current: str) -> None:
    """Una cita ya pasada se puede editar; no se puede mover una cita al pasado."""
    new = changes.get("date", current)
    if new == current:
        return
    if not new:
        raise field_error("date", "es obligatorio")
    try:
        not_past(new)
    except ValueError as exc:
        raise field_error("date", str(exc)) from None
