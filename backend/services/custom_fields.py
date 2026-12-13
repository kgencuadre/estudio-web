"""Campos propios del rubro para la ficha del cliente y la cita: tipo y obligatorios."""
import math
from datetime import date

from fastapi import HTTPException

from backend.services import terms

MAX_TEXT = 200
MAX_LONGTEXT = 2000


def specs(db) -> dict[str, list[dict]]:
    rubro = terms.current(db)
    if rubro is None:
        return {"client": [], "appointment": []}
    return rubro.fields.model_dump()


def _value(field: dict, raw):
    """Valor ya convertido al tipo del campo; ValueError si no lo cumple."""
    kind = field["type"]
    if kind == "boolean":
        if isinstance(raw, bool):
            return raw
        raise ValueError("debe ser sí o no")
    if isinstance(raw, bool):
        raise ValueError("no es válido")
    if kind == "number":
        try:
            number = float(raw)
        except (TypeError, ValueError):
            number = math.nan
        if not math.isfinite(number):
            raise ValueError("debe ser un número")
        return int(number) if number.is_integer() else number
    text = str(raw).strip()
    if kind == "date":
        try:
            return date.fromisoformat(text).isoformat()
        except ValueError:
            raise ValueError("debe ser una fecha") from None
    if kind == "select" and text not in field["options"]:
        raise ValueError("no es una de las opciones")
    limit = MAX_LONGTEXT if kind == "longtext" else MAX_TEXT
    if len(text) > limit:
        raise ValueError(f"admite hasta {limit} caracteres")
    return text


def _blank(value) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def clean(db, entity: str, values: dict, stored: dict | None = None) -> dict:
    """Valida lo que llega y devuelve un diccionario nuevo para guardar.

    Lo guardado de campos que el rubro ya no define se conserva tal cual.
    """
    fields = specs(db)[entity]
    keys = {field["key"] for field in fields}
    unknown = sorted(set(values) - keys - set(stored or {}))
    if unknown:
        raise HTTPException(status_code=422, detail=f"Campo desconocido: {', '.join(unknown)}")
    result = {key: value for key, value in (stored or {}).items() if key not in keys}
    for field in fields:
        raw = values.get(field["key"])
        try:
            value = None if _blank(raw) else _value(field, raw)
        except ValueError as error:
            raise HTTPException(status_code=422, detail=f"«{field['label']}» {error}.") from error
        # Una casilla obligatoria es un consentimiento: tiene que estar marcada.
        if field["required"] and (value is None or value is False):
            raise HTTPException(status_code=422, detail=f"Falta completar «{field['label']}».")
        if value is not None:
            result[field["key"]] = value
    return result
