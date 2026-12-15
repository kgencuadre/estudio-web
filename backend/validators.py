"""Tipos de datos con reglas y mensajes en español, para las entradas de la API."""
import re
import unicodedata
from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, available_timezones

from pydantic import AfterValidator, BeforeValidator, Field


MAX_NAME = 120
MAX_PHONE = 40
MAX_EMAIL = 200
MAX_TITLE = 180
MAX_PLACE = 500
MAX_MESSAGE = 2000
MAX_CHAT_MESSAGE = 4000
MAX_SESSION_TOKEN = 200
MAX_NOTES = 10_000  # las citas importadas de un calendario traen notas largas
# El punto separa las partes del dominio sin ambigüedad: así no se puede forzar una búsqueda cuadrática.
_EMAIL = re.compile(r"^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$")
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
    from backend.services import business  # aquí: business lee la base, que usa estos validadores

    return business.today()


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
# El largo se comprueba antes que el formato.
BoundedEmail = Annotated[str, Field(max_length=MAX_EMAIL), AfterValidator(_email)]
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

# Símbolos y códigos que se anteponen a los precios.
CURRENCIES = frozenset("""
$ US$ U$S € £ ¥ S/ Bs Bs. R$ Q ₡ ₲ ₱ RD$ C$ L B/. $U CHF
ARS AUD BOB BRL CAD CHF CLP CNY COP CRC CUP DOP EUR GBP GTQ HNL JPY MXN NIO
PAB PEN PYG USD UYU VES
""".split())


def _currency(value: str) -> str:
    text = value.strip()
    if not text:
        return ""
    match = next((item for item in CURRENCIES if item.casefold() == text.casefold()), None)
    if match is None:
        raise ValueError("usa un símbolo o código real, como $, €, CLP o USD")
    return match


def _timezone(value: str) -> str:
    text = value.strip()
    if text and text not in available_timezones():
        raise ValueError("no existe; escribe una como America/Santiago")
    return text


def _country(value: str) -> str:
    text = value.strip().upper()
    if text and not re.fullmatch(r"[A-Z]{2}", text):
        raise ValueError("escribe las dos letras del país, como CL, PE o CO")
    return text


def _hex_color(value: str) -> str:
    text = value.strip().lower()
    if text and not re.fullmatch(r"#[0-9a-f]{6}", text):
        raise ValueError("escribe un color como #1d4ed8")
    return text


SITE_THEMES = ("dark", "light", "instagram", "facebook")


def _site_theme(value: str) -> str:
    text = value.strip().lower()
    if text and text not in SITE_THEMES:
        raise ValueError("elige uno de: " + ", ".join(SITE_THEMES))
    return text


def _times_list(value: str) -> str:
    items = [_hour(item) for item in value.split(",") if item.strip()]
    return ", ".join(sorted(set(items)))


def _weekdays_list(value: str) -> str:
    items = {item.strip() for item in value.split(",") if item.strip()}
    if not items <= set("1234567"):
        raise ValueError("usa números del 1 (lunes) al 7 (domingo), separados por comas")
    return ",".join(sorted(items))


def _dates_list(value: str) -> str:
    items = [_iso_date(item) for item in value.split(",") if item.strip()]
    return ", ".join(sorted(set(items)))


def _optional_hour(value: str) -> str:
    return _hour(value) if value.strip() else ""


TimesList = Annotated[str, AfterValidator(_times_list)]
WeekdaysList = Annotated[str, AfterValidator(_weekdays_list)]
DatesList = Annotated[str, AfterValidator(_dates_list)]
OptionalHour = Annotated[str, AfterValidator(_optional_hour)]
Currency = Annotated[str, AfterValidator(_currency)]
CountryCode = Annotated[str, AfterValidator(_country)]
TimeZoneName = Annotated[str, AfterValidator(_timezone)]
HexColor = Annotated[str, AfterValidator(_hex_color)]
SiteTheme = Annotated[str, AfterValidator(_site_theme)]
