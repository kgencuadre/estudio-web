"""Servicios para gestión y expiración automática de galerías."""

import calendar
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import AutomationRun, Gallery
from backend.services.drive import delete_file_from_drive
from backend.services.thumbnails import delete_copies
from backend.services.whatsapp import send_whatsapp_text


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _add_months(dt: datetime, months: int) -> datetime:
    total_months = dt.month - 1 + months
    year = dt.year + total_months // 12
    month = total_months % 12 + 1
    day = min(dt.day, calendar.monthrange(year, month)[1])
    return dt.replace(year=year, month=month, day=day)


def compute_expires_at(value: int | None, unit: str | None) -> datetime | None:
    """Calcula la fecha UTC de expiración según valor y unidad (days, months, years)."""
    if not value or value <= 0 or not unit:
        return None
    now = utcnow()
    u = unit.strip().lower()
    if u in ("day", "days", "dia", "dias", "días"):
        return now + timedelta(days=value)
    if u in ("month", "months", "mes", "meses"):
        return _add_months(now, value)
    if u in ("year", "years", "ano", "anos", "año", "años"):
        return _add_months(now, value * 12)
    return None


def is_gallery_expired(gallery: Gallery) -> bool:
    if not gallery.expires_at:
        return False
    exp = gallery.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    return exp <= utcnow()


def delete_gallery_and_files(db: Session, gallery: Gallery) -> None:
    """Elimina las fotos (de Drive o disco local), la subcarpeta en Drive y luego la galería."""
    for p in list(gallery.photos):
        delete_copies(p.filename)
        if p.storage_type == "drive" and p.drive_file_id:
            try:
                delete_file_from_drive(db, p.drive_file_id)
            except Exception:
                pass
        else:
            fp = Path(settings.UPLOAD_DIR) / p.filename
            if fp.exists():
                fp.unlink()
    if gallery.drive_folder_id:
        try:
            delete_file_from_drive(db, gallery.drive_folder_id)
        except Exception:
            pass
    db.delete(gallery)
    db.commit()


async def notify_expiring_galleries(db: Session) -> int:
    """Envía un aviso por WhatsApp 3 días antes de que expire una galería."""
    now = utcnow()
    threshold = now + timedelta(days=3)
    candidates = (
        db.query(Gallery)
        .filter(
            Gallery.expires_at.isnot(None),
            Gallery.expiry_notified_at.is_(None),
        )
        .all()
    )
    notified = 0
    for g in candidates:
        exp = g.expires_at
        if exp is None:
            continue
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if not (now < exp <= threshold):
            continue

        phone = (g.client.phone if g.client else "") or ""
        client_name = (g.client.name if g.client else "") or "hola"
        days_left = max(1, (exp - now).days or 1)

        if phone.strip():
            msg = (
                f"Hola {client_name} 😊 Te recordamos que tu galería \"{g.title}\" "
                f"vence en {days_left} {'día' if days_left == 1 else 'días'} y luego se eliminará automáticamente. "
                "Descarga tus fotos antes de que se borre 📸"
            )
            res = await send_whatsapp_text(phone.strip(), msg)
            status_str = "ok" if res.get("sent") else "omitido"
            summary = (
                f"Aviso de vencimiento ({days_left}d) enviado por WhatsApp a {phone} para '{g.title}'"
                if res.get("sent")
                else f"Aviso de vencimiento ({days_left}d) para '{g.title}': {res.get('reason', 'sin envío')}"
            )
        else:
            status_str = "omitido"
            summary = f"Galería '{g.title}' vence en {days_left}d, pero el cliente no tiene teléfono."

        g.expiry_notified_at = now
        db.add(
            AutomationRun(
                workflow_id=None,
                workflow_name="Aviso vencimiento de galería (3 días)",
                trigger_type="gallery_expiring_soon",
                status=status_str,
                summary=summary,
            )
        )
        db.commit()
        notified += 1
    return notified


def cleanup_expired_galleries(db: Session) -> int:
    """Elimina automáticamente todas las galerías cuyo cronómetro llegó a cero."""
    now = utcnow()
    candidates = db.query(Gallery).filter(Gallery.expires_at.isnot(None)).all()
    removed = 0
    for g in candidates:
        exp = g.expires_at
        if exp is None:
            continue
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp <= now:
            delete_gallery_and_files(db, g)
            removed += 1
    return removed
