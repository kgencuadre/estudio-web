"""Tipos de datos con reglas y mensajes en español, para las entradas de la API."""
import unicodedata
import re
from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from pydantic import AfterValidator, BeforeValidator, Field

from backend.config import settings

MAX_NAME = 120
MAX_PHONE = 40
MAX_EMAIL = 200
MAX_TITLE = 180
MAX_PLACE = 500
MAX_MESSAGE = 2000
MAX_CHAT_MESSAGE = 4000
MAX_SESSION_TOKEN = 200
MAX_NOTES = 10_000  # las citas importadas de un calendario traen notas largas
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_HOUR = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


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


def studio_today() -> date:
    return datetime.now(ZoneInfo(settings.CALENDAR_TIMEZONE)).date()


def not_past(value: str) -> str:
    """Admite vacío; una fecha ya escrita debe ser hoy o posterior."""
    if value and date.fromisoformat(value) < studio_today():
        raise ValueError("no puede ser una fecha pasada")
    return value


def _hour(value: str) -> str:
    value = value.strip()
    if not _HOUR.match(value):
        raise ValueError("debe tener el formato HH:MM (de 00:00 a 23:59)")
    return value


# Para campos opcionales en cambios parciales: se pueden omitir, pero no mandar vacíos.
NotNull = BeforeValidator(_required)
Name = Annotated[str, Field(max_length=MAX_NAME), AfterValidator(_not_blank)]
Money = Annotated[float, Field(ge=0, allow_inf_nan=False)]
Email = Annotated[str, AfterValidator(_email)]
IsoDate = Annotated[str, AfterValidator(_iso_date)]
FutureDate = Annotated[IsoDate, AfterValidator(not_past)]
Hour = Annotated[str, AfterValidator(_hour)]
Title = Annotated[str, Field(max_length=MAX_TITLE), AfterValidator(_not_blank)]
ChatMessage = Annotated[str, Field(max_length=MAX_CHAT_MESSAGE), AfterValidator(_not_blank)]
PersonName = Annotated[str, Field(max_length=MAX_NAME)]
Phone = Annotated[str, Field(max_length=MAX_PHONE)]
BoundedEmail = Annotated[Email, Field(max_length=MAX_EMAIL)]
Place = Annotated[str, Field(max_length=MAX_PLACE)]
Message = Annotated[str, Field(max_length=MAX_MESSAGE)]
Notes = Annotated[str, Field(max_length=MAX_NOTES)]
AppointmentStatus = Literal["pendiente", "confirmada", "completada", "cancelada"]
BookingStatus = Literal["nuevo", "contactado", "confirmado", "cancelado"]


MAX_SLUG = 80
MAX_PIN = 40
MAX_EXPIRY = 3650
ExpiryUnit = Literal["days", "months", "years", ""]


def slug_text(text: str) -> str:
    """Deja solo a-z, 0-9 y guiones: «a b/../Ñ» pasa a «a-b-n»."""
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:MAX_SLUG]


def _slug(value: str) -> str:
    if not value.strip():
        return ""
    clean = slug_text(value)
    if not clean:
        raise ValueError("solo admite letras, números y guiones")
    return clean


Slug = Annotated[str, AfterValidator(_slug)]
