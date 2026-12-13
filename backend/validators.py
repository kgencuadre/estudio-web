"""Tipos de datos con reglas y mensajes en español, para las entradas de la API."""
import re
from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BeforeValidator, Field

MAX_NAME = 120
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _required(value):
    if value is None:
        raise ValueError("no puede quedar vacío")
    return value


def _not_blank(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("es obligatorio")
    return value


def _email(value: str) -> str:
    value = value.strip()
    if value and not _EMAIL.match(value):
        raise ValueError("no es un correo válido")
    return value


def _iso_date(value: str) -> str:
    value = value.strip()
    if not value:
        return value
    try:
        if not _ISO_DATE.match(value):
            raise ValueError
        date.fromisoformat(value)
    except ValueError:
        raise ValueError("no es una fecha válida (AAAA-MM-DD)") from None
    return value


# Para campos opcionales en cambios parciales: se pueden omitir, pero no mandar vacíos.
NotNull = BeforeValidator(_required)
Name = Annotated[str, Field(max_length=MAX_NAME), AfterValidator(_not_blank)]
Money = Annotated[float, Field(ge=0, allow_inf_nan=False)]
Email = Annotated[str, AfterValidator(_email)]
IsoDate = Annotated[str, AfterValidator(_iso_date)]
