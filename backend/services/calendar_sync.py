from datetime import datetime, timezone
import hashlib
import ipaddress
import socket
from urllib.parse import urljoin, urlparse

import httpx
from sqlalchemy.orm import Session

from backend.models import Appointment, ExternalCalendarFeed


def validate_feed_url(url: str) -> str:
    value = url.strip()
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("El enlace del calendario debe ser HTTPS y no incluir credenciales en la URL")
    try:
        addresses = {item[4][0] for item in socket.getaddrinfo(parsed.hostname, parsed.port or 443, type=socket.SOCK_STREAM)}
    except OSError as exc:
        raise ValueError("No se pudo encontrar el servidor del calendario") from exc
    if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
        raise ValueError("El enlace debe apuntar a un servidor público")
    return value


def sync_ics_feed(db: Session, feed: ExternalCalendarFeed) -> int:
    from backend.routers.calendar import _parse_events

    try:
        with httpx.Client(timeout=15, follow_redirects=False, headers={"User-Agent": "KGEncuadreCalendar/1.0"}) as client:
            current_url = validate_feed_url(feed.url)
            for attempt in range(5):
                response = client.get(current_url)
                if response.status_code not in (301, 302, 303, 307, 308):
                    break
                if attempt == 4 or not response.headers.get("location"):
                    raise ValueError("El calendario redirige demasiadas veces")
                current_url = validate_feed_url(urljoin(current_url, response.headers["location"]))
        response.raise_for_status()
        if len(response.content) > 5 * 1024 * 1024:
            raise ValueError("El calendario supera el límite de 5 MB")
        content_type = response.headers.get("content-type", "").lower()
        if "calendar" not in content_type and b"BEGIN:VCALENDAR" not in response.content[:4096]:
            raise ValueError("El enlace no entregó un calendario ICS válido")
        source = response.content.decode("utf-8-sig")
        events = list(_parse_events(source))
        if not events and "BEGIN:VEVENT" in source.upper():
            raise ValueError("No se pudieron leer los eventos del calendario")
        incoming_uids = set()
        count = 0
        for data in events:
            uid = data["ics_uid"] or hashlib.sha256(f"{data['title']}|{data['date']}|{data['time']}".encode()).hexdigest()
            incoming_uids.add(uid)
            existing = db.query(Appointment).filter(Appointment.ics_source_id == feed.id, Appointment.ics_uid == uid).first()
            if existing:
                for key, value in data.items():
                    if key != "ics_uid": setattr(existing, key, value)
            else:
                db.add(Appointment(**{**data, "ics_uid": uid}, ics_source_id=feed.id, is_personal=True, status="confirmada", created_by="ics"))
            count += 1
        stale = db.query(Appointment).filter(Appointment.ics_source_id == feed.id).all()
        for item in stale:
            if item.ics_uid not in incoming_uids:
                db.delete(item)
        feed.last_synced_at = datetime.now(timezone.utc)
        feed.last_error = ""
        db.commit()
        return count
    except Exception as exc:
        db.rollback()
        feed.last_error = str(exc)[:500]
        feed.last_synced_at = datetime.now(timezone.utc)
        db.add(feed)
        db.commit()
        raise


def sync_all_ics_feeds(db: Session) -> None:
    for feed in db.query(ExternalCalendarFeed).all():
        try:
            sync_ics_feed(db, feed)
        except Exception:
            continue
