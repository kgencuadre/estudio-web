"""Recordatorios automáticos antes de la cita y por saldo pendiente, por el canal del cliente."""
import logging
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from backend.models import Appointment, Client, Conversation, ReminderConfig
from backend.services import availability, business, inbox
from backend.services.delivery import deliver_notice

log = logging.getLogger(__name__)

AUTHOR = "Recordatorio"


def get_config(db: Session) -> ReminderConfig:
    cfg = db.get(ReminderConfig, 1)
    if not cfg:
        cfg = ReminderConfig(id=1, appointment_enabled=False, hours_before=24, balance_enabled=False)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def update_config(
    db: Session,
    *,
    appointment_enabled: bool,
    hours_before: int,
    balance_enabled: bool,
) -> ReminderConfig:
    cfg = get_config(db)
    cfg.appointment_enabled = appointment_enabled
    cfg.hours_before = hours_before
    cfg.balance_enabled = balance_enabled
    db.commit()
    db.refresh(cfg)
    return cfg


def _money(value: float, db: Session) -> str:
    return f"{business.profile(db).currency}{value:,.0f}".replace(",", ".")


def _digits(phone: str) -> str:
    return "".join(ch for ch in (phone or "") if ch.isdigit())


def _find_conversation(db: Session, *, client_id: int | None, phone: str) -> Conversation | None:
    if client_id:
        conv = (
            db.query(Conversation)
            .filter(Conversation.client_id == client_id, Conversation.channel == "whatsapp", Conversation.blocked.is_(False))
            .order_by(Conversation.id.desc())
            .first()
        )
        if conv:
            return conv
    clean = _digits(phone)
    if len(clean) >= 8:
        tail = clean[-8:]
        for conv in db.query(Conversation).filter(Conversation.channel == "whatsapp", Conversation.blocked.is_(False)).order_by(Conversation.id.desc()).all():
            if _digits(conv.phone).endswith(tail):
                return conv
    return None


def _send_once(db: Session, conv: Conversation, external_id: str, text: str) -> bool:
    if inbox.already_sent(db, external_id):
        return False
    delivered, reason = deliver_notice(db, conv, text)
    if not delivered:
        # Sin envío no se anota el mensaje: así el siguiente intento lo vuelve a probar.
        log.warning("Recordatorio %s no salió (chat %s): %s", external_id, conv.id, reason)
        return False
    inbox.add_message(db, conv.id, role="assistant", content=text, external_id=external_id, sender="auto", author=AUTHOR)
    db.commit()
    return True


def run_due_reminders(db: Session, *, now: datetime | None = None) -> dict[str, int]:
    """Envía recordatorios pendientes una sola vez según el reloj indicado (o la hora actual)."""
    cfg = get_config(db)
    current = now or business.now(db)
    if current.tzinfo is None:
        current = current.replace(tzinfo=business.zone(db))

    appointments_sent = 0
    balance_sent = 0

    if cfg.appointment_enabled:
        horizon = current + timedelta(hours=cfg.hours_before)
        appts = (
            db.query(Appointment)
            .filter(Appointment.status.in_(("pendiente", "confirmada")), Appointment.is_personal.is_(False))
            .all()
        )
        for appt in appts:
            try:
                appt_dt = datetime.strptime(f"{appt.date} {appt.time}", "%Y-%m-%d %H:%M").replace(tzinfo=current.tzinfo)
            except ValueError:
                continue
            if not (current < appt_dt <= horizon):
                continue
            conv = _find_conversation(db, client_id=appt.client_id, phone=appt.phone)
            if not conv:
                continue
            name = appt.client_name or conv.contact_name or "Hola"
            text = (
                f"Hola {name}, te recordamos tu cita ({appt.title}) el {appt.date} a las {appt.time}. "
                "Responde CONFIRMAR para confirmar o REPROGRAMAR si necesitas cambiar la hora."
            )
            if _send_once(db, conv, f"reminder:appt:{appt.id}", text):
                appointments_sent += 1

    if cfg.balance_enabled:
        clients = db.query(Client).filter(Client.total_amount > Client.amount_paid).all()
        today_iso = current.date().isoformat()
        for cl in clients:
            balance = max(0.0, (cl.total_amount or 0.0) - (cl.amount_paid or 0.0))
            if balance <= 0:
                continue
            conv = _find_conversation(db, client_id=cl.id, phone=cl.phone)
            if not conv:
                continue
            text = (
                f"Hola {cl.name}, te recordamos que tienes un saldo pendiente de {_money(balance, db)}. "
                "Escríbenos por aquí para coordinar el pago o confirmar."
            )
            if _send_once(db, conv, f"reminder:balance:{cl.id}:{today_iso}", text):
                balance_sent += 1

    return {"appointments_sent": appointments_sent, "balance_sent": balance_sent}


def handle_reminder_reply(db: Session, conv: Conversation, user_message: str) -> str | None:
    """Procesa CONFIRMAR o REPROGRAMAR cuando el cliente responde a un recordatorio."""
    clean = (user_message or "").strip().lower()
    if clean not in ("confirmar", "confirmo", "reprogramar"):
        return None
    if conv.channel != "whatsapp":
        return None
    today_iso = business.today(db).isoformat()
    q = db.query(Appointment).filter(
        Appointment.date >= today_iso,
        Appointment.status.in_(("pendiente", "confirmada")),
    )
    appts = [
        a for a in q.order_by(Appointment.date.asc(), Appointment.time.asc()).all()
        if (conv.client_id and a.client_id == conv.client_id)
        or (len(_digits(conv.phone)) >= 8 and _digits(a.phone).endswith(_digits(conv.phone)[-8:]))
    ]
    if not appts:
        return None
    appt = appts[0]
    if clean in ("confirmar", "confirmo"):
        appt.status = "confirmada"
        db.commit()
        return f"¡Perfecto! Tu cita del {appt.date} a las {appt.time} quedó confirmada."
    upcoming = availability.available_days(db, days_ahead=7)[:3]
    if upcoming:
        opts = "; ".join(f"{d['date']}: {', '.join(d['times'][:3])}" for d in upcoming)
        return f"Claro, podemos reprogramar tu cita del {appt.date}. Próximas horas libres: {opts}. ¿Cuál prefieres?"
    return "Claro, indícanos qué nuevo día y hora prefieres para reprogramar tu cita."
