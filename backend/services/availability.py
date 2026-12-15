"""Días y horas que la web puede ofrecer: horario de atención menos bloqueos y citas."""

from datetime import date, timedelta

from sqlalchemy.orm import Session

from backend.models import Appointment, SiteSettings
from backend.services.agenda import overlapping
from backend.validators import studio_today

DEFAULT_TIMES = "10:00, 11:00, 12:00, 15:00, 16:00, 17:00"
DEFAULT_WEEKDAYS = "1,2,3,4,5,6,7"
DAYS_AHEAD = 60


def _items(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


def _hours(cfg: SiteSettings | None) -> tuple[list[str], set[str], set[str]]:
    times = _items((cfg.booking_times if cfg else "") or DEFAULT_TIMES)
    weekdays = set(_items((cfg.booking_weekdays if cfg else "") or DEFAULT_WEEKDAYS))
    blocked = set(_items((cfg.booking_blocked_dates if cfg else "") or ""))
    return times, weekdays, blocked


def _appointments(db: Session, first: date, last: date) -> dict[str, list[Appointment]]:
    rows = db.query(Appointment).filter(
        Appointment.date >= first.isoformat(), Appointment.date <= last.isoformat(), Appointment.status != "cancelada"
    )
    by_day: dict[str, list[Appointment]] = {}
    for row in rows:
        by_day[row.date] = [*by_day.get(row.date, []), row]
    return by_day


def available_days(db: Session, days_ahead: int = DAYS_AHEAD) -> list[dict]:
    """Desde mañana: el mismo día se coordina hablando, no por el formulario."""
    times, weekdays, blocked = _hours(db.get(SiteSettings, 1))
    first = studio_today() + timedelta(days=1)
    busy = _appointments(db, first, first + timedelta(days=days_ahead - 1))
    result = []
    for offset in range(days_ahead):
        day = first + timedelta(days=offset)
        iso = day.isoformat()
        if iso in blocked or str(day.isoweekday()) not in weekdays:
            continue
        free = [time for time in times if not overlapping(busy.get(iso, []), time)]
        if free:
            result.append({"date": iso, "times": free})
    return result


def booking_error(db: Session, iso_date: str, time: str) -> str:
    """Motivo por el que no se puede pedir esa fecha (y hora); vacío si se puede."""
    if not iso_date:
        return ""
    times, weekdays, blocked = _hours(db.get(SiteSettings, 1))
    day = date.fromisoformat(iso_date)
    if iso_date in blocked or str(day.isoweekday()) not in weekdays:
        return "Ese día no está disponible. Elige otro."
    if not time:
        return ""
    taken = overlapping(_appointments(db, day, day).get(iso_date, []), time)
    if day <= studio_today() or time not in times or taken:
        return "Esa hora ya no está disponible. Elige otra."
    return ""


def free_times_for_date(db: Session, iso_date: str, duration_minutes: int = 60) -> list[str]:
    """Horas libres reales para una fecha YYYY-MM-DD según horario, bloqueos y citas."""
    try:
        day = date.fromisoformat((iso_date or "").strip())
    except ValueError:
        return []
    times, weekdays, blocked = _hours(db.get(SiteSettings, 1))
    iso = day.isoformat()
    if day < studio_today() or iso in blocked or str(day.isoweekday()) not in weekdays:
        return []
    busy = _appointments(db, day, day).get(iso, [])
    return [t for t in times if not overlapping(busy, t, duration_minutes)]
