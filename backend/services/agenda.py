"""Validación de invariantes de dominio para la agenda de sesiones."""

from sqlalchemy.orm import Session

from backend.models import Appointment


def _minute_of_day(value: str) -> int:
    try:
        hour, minute = value.split(":", 1)
        return int(hour) * 60 + int(minute[:2])
    except (ValueError, AttributeError):
        return 0


def find_appointment_conflict(
    db: Session,
    date: str,
    time: str,
    exclude_id: int | None = None,
    duration_minutes: int = 60,
) -> Appointment | None:
    """Returns any active appointment or personal block that overlaps this time range."""
    clean_date = (date or "").strip()
    clean_time = (time or "").strip()
    if not clean_date or not clean_time:
        return None
    q = db.query(Appointment).filter(Appointment.date == clean_date, Appointment.status != "cancelada")
    if exclude_id is not None:
        q = q.filter(Appointment.id != exclude_id)
    return overlapping(q.order_by(Appointment.time.asc()).all(), clean_time, duration_minutes)


def overlapping(appointments: list[Appointment], time: str, duration_minutes: int = 60) -> Appointment | None:
    """La primera cita que se cruza con ese rango horario, o ninguna."""
    start = _minute_of_day(time)
    end = start + max(1, duration_minutes or 60)
    for appt in appointments:
        other_start = _minute_of_day(appt.time)
        other_end = other_start + max(1, appt.duration_minutes or 60)
        if start < other_end and other_start < end:
            return appt
    return None
