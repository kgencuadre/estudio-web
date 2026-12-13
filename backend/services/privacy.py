"""Quita datos personales de las conversaciones que se usan como ejemplo para la IA."""

import re

from sqlalchemy.orm import Session

from backend.services import terms
from backend.models import Client, Conversation

MIN_PHONE_DIGITS = 8
MIN_NAME_LENGTH = 3
# Palabras que pueden venir en un nombre guardado y no identifican a nadie.
COMMON_WORDS = {
    "del", "las", "los", "san", "santa", "cliente", "foto", "fotos",
    "chat", "web", "hola",
}

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_RUT = re.compile(r"\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b")
_NUMBER = re.compile(r"\+?\d[\d\s().-]{6,}\d")
_DATE = re.compile(r"(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}-\d{1,2}-\d{4})")
_SELF_NAME = re.compile(r"\b((?i:me llamo|mi nombre es))\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)*")
_HEADER_PHONE = re.compile(r"^- Tel[eé]fono:.*\n?", re.MULTILINE)
_HEADER_TITLE = re.compile(r"^# Conversación destacada:.*$", re.MULTILINE)


def _hide_phone(match: re.Match) -> str:
    value = match.group(0)
    digits = sum(ch.isdigit() for ch in value)
    if digits < MIN_PHONE_DIGITS or _DATE.fullmatch(value.strip()):
        return value
    return "[teléfono]"


def known_names(db: Session) -> set[str]:
    """Palabras que forman los nombres de clientes y contactos guardados."""
    rows = db.query(Client.name).all() + db.query(Conversation.contact_name).all()
    words = {word for (name,) in rows for word in re.findall(r"[^\W\d_]+", name or "")}
    common = COMMON_WORDS | {word.singular.lower() for word in terms.words(db).values()}
    return {w for w in words if len(w) >= MIN_NAME_LENGTH and w.lower() not in common}


def anonymize(text: str, names: set[str]) -> str:
    clean = _HEADER_PHONE.sub("", text)
    clean = _HEADER_TITLE.sub("# Conversación de ejemplo", clean)
    clean = _EMAIL.sub("[correo]", clean)
    clean = _RUT.sub("[rut]", clean)
    clean = _NUMBER.sub(_hide_phone, clean)
    clean = _SELF_NAME.sub(r"\1 [nombre]", clean)
    if names:
        pattern = "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True))
        clean = re.sub(rf"\b(?:{pattern})\b", "[nombre]", clean, flags=re.IGNORECASE)
    return clean
