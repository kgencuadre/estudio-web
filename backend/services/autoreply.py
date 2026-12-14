"""Saludo y aviso de ausencia. Solo en los chats que atiende una persona: en el resto contesta la IA."""
import re
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from backend.models import AutoReplyConfig, Conversation, Message, SiteSettings
from backend.services import business
from backend.services.inbox import add_message

AUTHOR = "Automático"
GREET_AGAIN_AFTER = timedelta(days=14)
DAY_NAMES = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def zone() -> ZoneInfo:
    return ZoneInfo(business.profile().timezone)


def config(db: Session) -> AutoReplyConfig:
    """Lo guardado, o los valores iniciales (todo apagado) sin escribir nada."""
    return db.get(AutoReplyConfig, 1) or AutoReplyConfig(
        id=1, greeting_enabled=False, greeting_text="Hola {nombre}, gracias por escribir a {negocio}.",
        away_enabled=False, away_text="Gracias por escribir. Ahora no estamos: atendemos {horario}.",
        open_time="09:00", close_time="18:00", weekdays="1,2,3,4,5", person_first=False, pause_minutes=60,
    )


def _holidays(db: Session) -> set[str]:
    """Los mismos días bloqueados de la agenda."""
    site = db.get(SiteSettings, 1)
    return {day.strip() for day in ((site.booking_blocked_dates if site else "") or "").split(",") if day.strip()}


def _works(cfg: AutoReplyConfig, holidays: set[str], day: date) -> bool:
    return str(day.isoweekday()) in cfg.weekdays.split(",") and day.isoformat() not in holidays


def _is_open(cfg: AutoReplyConfig, holidays: set[str], now: datetime) -> bool:
    return _works(cfg, holidays, now.date()) and cfg.open_time <= now.strftime("%H:%M") < cfg.close_time


def _next_opening(cfg: AutoReplyConfig, holidays: set[str], now: datetime) -> str:
    """Identifica el periodo cerrado: es el mismo desde que se cierra hasta que se vuelve a abrir."""
    opens = time.fromisoformat(cfg.open_time)
    for offset in range(366):
        day = now.date() + timedelta(days=offset)
        if _works(cfg, holidays, day) and datetime.combine(day, opens, now.tzinfo) > now:
            return day.isoformat()
    return "cerrado"


def _fill(text: str, cfg: AutoReplyConfig, conv: Conversation) -> str:
    profile = business.profile()
    days = ", ".join(DAY_NAMES[int(day) - 1] for day in cfg.weekdays.split(","))
    values = {
        "nombre": (conv.client.name if conv.client else "") or conv.contact_name or "",
        "negocio": profile.name, "direccion": profile.address,
        "telefono": profile.contact_phone, "correo": profile.contact_email,
        "horario": f"{days} de {cfg.open_time} a {cfg.close_time}",
    }
    filled = re.sub(r"\{(\w+)\}", lambda match: values.get(match[1], match[0]), text)
    return re.sub(r" +([,.!?])", r"\1", filled)  # «Hola , …» cuando no hay nombre


def _new_contact(db: Session, conv: Conversation, now: datetime) -> bool:
    """No había mensajes recientes antes del que acaba de llegar."""
    previous = (db.query(Message.created_at).filter(Message.conversation_id == conv.id)
                .order_by(Message.id.desc()).offset(1).first())
    if not previous:
        return True
    last = previous[0] if previous[0].tzinfo else previous[0].replace(tzinfo=timezone.utc)
    return now - last > GREET_AGAIN_AFTER


def reply(db: Session, conv: Conversation) -> str:
    """El mensaje automático que corresponde, ya guardado; vacío si no toca."""
    cfg, now = config(db), _now().astimezone(zone())
    holidays = _holidays(db)
    if cfg.away_enabled and not _is_open(cfg, holidays, now):
        key, template = f"auto:away:{conv.id}:{_next_opening(cfg, holidays, now)}", cfg.away_text
    elif cfg.greeting_enabled and _new_contact(db, conv, now):
        key, template = f"auto:greet:{conv.id}:{now.date().isoformat()}", cfg.greeting_text
    else:
        return ""
    if db.query(Message.id).filter(Message.external_id == key).first():
        return ""
    text = _fill(template, cfg, conv)
    add_message(db, conv.id, role="assistant", content=text, external_id=key, sender="auto", author=AUTHOR)
    db.commit()
    return text
