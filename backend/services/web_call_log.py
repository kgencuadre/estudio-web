"""Registro en base de datos de las llamadas web y sus grabaciones."""
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import SessionLocal
from backend.models import WebCallLog

MAX_RECORDING_BYTES = 40 * 1024 * 1024
RECORDING_EXTENSIONS = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a"}
RECORDINGS_DIR = "call_recordings"


def recordings_path() -> Path:
    path = Path(settings.UPLOAD_DIR) / RECORDINGS_DIR
    path.mkdir(parents=True, exist_ok=True)
    return path


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def log_created(call_id: str, caller_name: str, phone: str, visitor_id: str = "", direction: str = "entrante") -> None:
    with SessionLocal() as db:
        db.add(WebCallLog(call_id=call_id, caller_name=caller_name, phone=phone, visitor_id=visitor_id, direction=direction))
        db.commit()


def log_answered(call_id: str, answered_by: str) -> None:
    with SessionLocal() as db:
        row = db.scalar(select(WebCallLog).where(WebCallLog.call_id == call_id))
        if row is None:
            return
        row.answered_at = _now()
        row.answered_by = answered_by
        row.outcome = "contestada"
        db.commit()


def log_ended(call_id: str, reason: str) -> None:
    with SessionLocal() as db:
        row = db.scalar(select(WebCallLog).where(WebCallLog.call_id == call_id))
        if row is None or row.ended_at is not None:
            return
        row.ended_at = _now()
        if row.answered_at is not None:
            row.duration_seconds = max(0, int((_aware(row.ended_at) - _aware(row.answered_at)).total_seconds()))
        elif reason == "rejected":
            row.outcome = "rechazada"
        else:
            row.outcome = "perdida"
        db.commit()


def log_out(row: WebCallLog) -> dict:
    return {
        "id": row.id,
        "call_id": row.call_id,
        "caller_name": row.caller_name,
        "phone": row.phone,
        "started_at": _aware(row.started_at).isoformat() if row.started_at else None,
        "outcome": row.outcome,
        "answered_by": row.answered_by,
        "duration_seconds": row.duration_seconds,
        "has_recording": bool(row.recording_file),
        "direction": row.direction or "entrante",
        "visitor_id": row.visitor_id or "",
    }


def list_logs(db: Session, limit: int = 100) -> list[dict]:
    rows = db.scalars(select(WebCallLog).order_by(WebCallLog.started_at.desc(), WebCallLog.id.desc()).limit(limit)).all()
    return [log_out(row) for row in rows]


def delete_log(db: Session, log_id: int) -> bool:
    row = db.get(WebCallLog, log_id)
    if row is None:
        return False
    if row.recording_file:
        (recordings_path() / row.recording_file).unlink(missing_ok=True)
    db.delete(row)
    db.commit()
    return True


def visitor_contact(db: Session, log_id: object) -> tuple[str, str, str] | None:
    """Visitante, nombre y teléfono de una entrada del registro; None si no se puede llamar."""
    if not isinstance(log_id, int) or isinstance(log_id, bool):
        return None
    row = db.get(WebCallLog, log_id)
    if row is None or not row.visitor_id:
        return None
    return row.visitor_id, row.caller_name, row.phone
