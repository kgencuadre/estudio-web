import hmac
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import re
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.services import terms
from backend.services import business
from backend.config import settings
from backend.database import get_db
from backend.models import Appointment, ExternalCalendarFeed
from backend.services.agenda import find_appointment_conflict
from backend.services.auth import verify_admin_token
from backend.services.calendar_sync import sync_ics_feed, validate_feed_url

router = APIRouter(tags=["calendar"])
DEFAULT_UID_DOMAIN = "agenda.local"


def _uid_domain(db) -> str:
    """El del rubro si ya publicó eventos con él; así no se duplican al importar."""
    rubro = terms.current(db)
    return (rubro.legacy_uid_domain if rubro else "") or DEFAULT_UID_DOMAIN


class CalendarFeedCreate(BaseModel):
    url: str
    title: str = "Calendario suscrito"


def _feed_out(feed: ExternalCalendarFeed):
    return {"id": feed.id, "url": feed.url, "title": feed.title, "last_synced_at": feed.last_synced_at, "last_error": feed.last_error}


@router.get("/api/admin/calendar/feeds")
def list_calendar_feeds(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return [_feed_out(feed) for feed in db.query(ExternalCalendarFeed).order_by(ExternalCalendarFeed.id).all()]


@router.post("/api/admin/calendar/feeds")
def add_calendar_feed(payload: CalendarFeedCreate, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    try:
        url = validate_feed_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    feed = db.query(ExternalCalendarFeed).filter(ExternalCalendarFeed.url == url).first()
    if not feed:
        feed = ExternalCalendarFeed(url=url, title=payload.title.strip()[:180] or "Calendario suscrito")
        db.add(feed)
        db.commit()
        db.refresh(feed)
    try:
        count = sync_ics_feed(db, feed)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"No se pudo sincronizar el calendario: {str(exc)[:200]}") from exc
    return {**_feed_out(feed), "imported": count}


@router.post("/api/admin/calendar/feeds/{feed_id}/sync")
def refresh_calendar_feed(feed_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    feed = db.query(ExternalCalendarFeed).filter(ExternalCalendarFeed.id == feed_id).first()
    if not feed:
        raise HTTPException(status_code=404, detail="Calendario suscrito no encontrado")
    try:
        count = sync_ics_feed(db, feed)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"No se pudo sincronizar: {str(exc)[:200]}") from exc
    return {**_feed_out(feed), "imported": count}


@router.delete("/api/admin/calendar/feeds/{feed_id}")
def remove_calendar_feed(feed_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    feed = db.query(ExternalCalendarFeed).filter(ExternalCalendarFeed.id == feed_id).first()
    if not feed:
        raise HTTPException(status_code=404, detail="Calendario suscrito no encontrado")
    db.query(Appointment).filter(Appointment.ics_source_id == feed.id).delete()
    db.delete(feed)
    db.commit()
    return {"deleted": True}


def _esc(value: str) -> str:
    return (value or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


@router.get("/calendar.ics/{token}")
def export_calendar_ics(token: str, db: Session = Depends(get_db)):
    if not settings.CALENDAR_ICS_TOKEN or not hmac.compare_digest(token.encode(), settings.CALENDAR_ICS_TOKEN.encode()):
        raise HTTPException(status_code=404, detail="Calendario no encontrado")
    tz_name = business.profile(db).timezone
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", f"PRODID:-//{_esc(business.profile(db).name)}//Agenda//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", f"X-WR-TIMEZONE:{tz_name}"]
    for item in db.query(Appointment).filter(Appointment.status != "cancelada").order_by(Appointment.date, Appointment.time).all():
        day = item.date.replace("-", "")
        time = item.time.replace(":", "")[:4].ljust(4, "0") + "00"
        try:
            start = datetime.strptime(day + time, "%Y%m%d%H%M%S")
        except ValueError:
            continue
        end_local = start + timedelta(minutes=max(1, item.duration_minutes or 60))
        uid = item.ics_uid or f"appointment-{item.id}@{_uid_domain(db)}"
        lines.extend(["BEGIN:VEVENT", f"UID:{_esc(uid)}", f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}", f"DTSTART;TZID={tz_name}:{start.strftime('%Y%m%dT%H%M%S')}", f"DTEND;TZID={tz_name}:{end_local.strftime('%Y%m%dT%H%M%S')}", f"SUMMARY:{_esc(item.title)}", f"DESCRIPTION:{_esc('Bloqueo personal' if item.is_personal else item.client_name)}", "END:VEVENT"])
    lines.append("END:VCALENDAR")
    return Response("\r\n".join(lines) + "\r\n", media_type="text/calendar; charset=utf-8", headers={"Cache-Control": "no-store"})


def _parse_events(text: str):
    unfolded = re.sub(r"\r?\n[ \t]", "", text)
    def unescape_ical(value: str) -> str:
        return re.sub(r"\\([nN,;\\])", lambda match: {"n": "\n", "N": "\n", ",": ",", ";": ";", "\\": "\\"}[match.group(1)], value).strip()

    for block in re.findall(r"BEGIN:VEVENT\s*(.*?)\s*END:VEVENT", unfolded, re.S | re.I):
        props: dict[str, tuple[dict[str, str], str]] = {}
        for line in block.splitlines():
            if ":" not in line:
                continue
            key, value = line.split(":", 1)
            sections = key.split(";")
            params = {part.split("=", 1)[0].upper(): part.split("=", 1)[1] for part in sections[1:] if "=" in part}
            props[sections[0].upper()] = (params, value.strip())
        _, start = props.get("DTSTART", ({}, ""))
        _, end = props.get("DTEND", ({}, ""))
        if not start:
            continue
        try:
            if len(start) == 8:
                local_start = datetime.strptime(start, "%Y%m%d")
                duration = 1440
            else:
                start_dt = datetime.strptime(start.rstrip("Z"), "%Y%m%dT%H%M%S" if len(start.rstrip("Z")) >= 15 else "%Y%m%dT%H%M")
                start_params = props.get("DTSTART", ({}, ""))[0]
                if start.endswith("Z"):
                    start_dt = start_dt.replace(tzinfo=timezone.utc).astimezone(business.zone()).replace(tzinfo=None)
                elif start_params.get("TZID"):
                    try: start_dt = start_dt.replace(tzinfo=ZoneInfo(start_params["TZID"])).astimezone(business.zone()).replace(tzinfo=None)
                    except Exception: pass
                local_start = start_dt
                if end and len(end) >= 15:
                    end_dt = datetime.strptime(end.rstrip("Z"), "%Y%m%dT%H%M%S" if len(end.rstrip("Z")) >= 15 else "%Y%m%dT%H%M")
                    if end.endswith("Z"):
                        end_dt = end_dt.replace(tzinfo=timezone.utc).astimezone(business.zone()).replace(tzinfo=None)
                    duration = max(5, int((end_dt - local_start).total_seconds() / 60))
                else:
                    duration = 60
            date = local_start.strftime("%Y-%m-%d")
            time = local_start.strftime("%H:%M")
            duration = min(duration, 1440)
        except ValueError:
            continue
        summary = unescape_ical(props.get("SUMMARY", ({}, "Personal"))[1]).replace("\n", " ")
        description = unescape_ical(props.get("DESCRIPTION", ({}, ""))[1])
        location = unescape_ical(props.get("LOCATION", ({}, ""))[1])
        yield {"ics_uid": unescape_ical(props.get("UID", ({}, ""))[1]), "title": summary[:180], "date": date, "time": time, "duration_minutes": duration, "notes": description[:10000], "location": location[:500]}


@router.post("/api/admin/calendar/import")
async def import_calendar_ics(file: UploadFile = File(...), db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    if file.size and file.size > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="El archivo ICS supera 5 MB")
    raw = await file.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="El archivo ICS supera 5 MB")
    try:
        source = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="El archivo ICS no está en UTF-8") from exc
    count = 0
    for data in _parse_events(source):
        existing = db.query(Appointment).filter(Appointment.ics_uid == data["ics_uid"], Appointment.ics_uid != "").first() if data["ics_uid"] else None
        if not existing and data["ics_uid"].startswith("appointment-") and data["ics_uid"].endswith((f"@{_uid_domain(db)}", f"@{DEFAULT_UID_DOMAIN}")):
            try:
                own_id = int(data["ics_uid"].split("-", 1)[1].split("@", 1)[0])
                existing = db.query(Appointment).filter(Appointment.id == own_id).first()
            except ValueError:
                pass
        if existing and existing.created_by != "ics":
            # Cita del estudio: el calendario solo la mueve; no borra cliente, estado ni notas.
            for key in ("date", "time", "duration_minutes"): setattr(existing, key, data[key])
        elif existing:
            for key, value in data.items(): setattr(existing, key, value)
            existing.is_personal = True
            existing.status = "confirmada"
        else:
            if find_appointment_conflict(db, data["date"], data["time"], duration_minutes=data["duration_minutes"]):
                continue
            db.add(Appointment(**data, status="confirmada", is_personal=True, created_by="ics"))
        count += 1
    db.commit()
    return {"imported": count}
