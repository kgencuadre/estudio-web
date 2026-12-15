"""Quita datos personales de las conversaciones que se usan como ejemplo para la IA."""

import re

from sqlalchemy.orm import Session

from backend.services import terms
from backend.models import (
    Appointment,
    Booking,
    Client,
    ClientReview,
    Conversation,
    Message,
    UnansweredQuestion,
    WhatsAppOptOut,
)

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


def _digits(phone: str) -> str:
    return "".join(ch for ch in (phone or "") if ch.isdigit())


def set_marketing_opt_in(db: Session, client_id: int, opt_in: bool) -> Client | None:
    cl = db.get(Client, client_id)
    if not cl:
        return None
    cl.marketing_opt_in = opt_in
    digits = _digits(cl.phone)
    if digits:
        existing = db.query(WhatsAppOptOut).filter(WhatsAppOptOut.phone == digits).first()
        if not opt_in and not existing:
            db.add(WhatsAppOptOut(phone=digits, reason="privacidad"))
        elif opt_in and existing:
            db.delete(existing)
    db.commit()
    db.refresh(cl)
    return cl


def export_client_data(db: Session, client_id: int) -> dict | None:
    cl = db.get(Client, client_id)
    if not cl:
        return None
    appts = db.query(Appointment).filter(Appointment.client_id == client_id).order_by(Appointment.id.asc()).all()
    bookings = db.query(Booking).filter(Booking.client_id == client_id).order_by(Booking.id.asc()).all()
    convs = db.query(Conversation).filter(Conversation.client_id == client_id).order_by(Conversation.id.asc()).all()
    reviews = db.query(ClientReview).filter(ClientReview.client_id == client_id).order_by(ClientReview.id.asc()).all()
    return {
        "client": {
            "id": cl.id,
            "name": cl.name,
            "phone": cl.phone,
            "email": cl.email,
            "notes": cl.notes,
            "marketing_opt_in": bool(cl.marketing_opt_in),
            "extra": cl.extra or {},
            "created_at": cl.created_at.isoformat() if cl.created_at else None,
        },
        "appointments": [
            {"id": a.id, "title": a.title, "date": a.date, "time": a.time, "status": a.status, "notes": a.notes}
            for a in appts
        ],
        "bookings": [
            {"id": b.id, "package_name": b.package_name, "preferred_date": b.preferred_date, "status": b.status, "message": b.message}
            for b in bookings
        ],
        "conversations": [
            {
                "id": cv.id,
                "channel": cv.channel,
                "phone": cv.phone,
                "contact_name": cv.contact_name,
                "messages": [
                    {"role": m.role, "content": m.content, "created_at": m.created_at.isoformat() if m.created_at else None}
                    for m in db.query(Message).filter(Message.conversation_id == cv.id).order_by(Message.id.asc()).all()
                ],
            }
            for cv in convs
        ],
        "reviews": [
            {"id": r.id, "rating": r.rating, "comment": r.comment, "status": r.status}
            for r in reviews
        ],
    }


def erase_client_data(db: Session, client_id: int) -> bool:
    """Borra todos los datos personales de un cliente sin dejar su nombre ni teléfono."""
    cl = db.get(Client, client_id)
    if not cl:
        return False

    tail = _digits(cl.phone)[-8:] if len(_digits(cl.phone)) >= 8 else ""
    convs = [
        cv for cv in db.query(Conversation).all()
        if cv.client_id == client_id or (tail and _digits(cv.phone).endswith(tail))
    ]
    conv_ids = [cv.id for cv in convs]
    if conv_ids:
        db.query(UnansweredQuestion).filter(UnansweredQuestion.conversation_id.in_(conv_ids)).delete(synchronize_session=False)
        for cv in convs:
            db.delete(cv)

    for appt in db.query(Appointment).all():
        if appt.client_id == client_id or (tail and _digits(appt.phone).endswith(tail)) or appt.client_name == cl.name:
            appt.client_id = None
            appt.client_name = "Eliminado"
            appt.phone = ""
            appt.notes = ""

    db.query(Booking).filter(Booking.client_id == client_id).delete(synchronize_session=False)
    if tail:
        for b in db.query(Booking).all():
            if _digits(b.phone).endswith(tail) or b.name == cl.name:
                db.delete(b)

    db.query(ClientReview).filter(ClientReview.client_id == client_id).delete(synchronize_session=False)
    for rev in db.query(ClientReview).all():
        if rev.author == cl.name:
            db.delete(rev)

    if tail:
        for opt in db.query(WhatsAppOptOut).all():
            if _digits(opt.phone).endswith(tail):
                db.delete(opt)

    db.delete(cl)
    db.commit()
    return True
