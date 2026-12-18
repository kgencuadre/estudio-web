"""Eventos en vivo para la app Mensajero (WebSocket). El token llega en el primer mensaje, nunca en la URL.

Vive en memoria y en un solo proceso, como `inbox_live`: el aviso de «hay eventos nuevos» es el
último `seq` confirmado (`app_events.latest_seq`), así que esperar no consulta la base.
"""
import asyncio
import json
import logging
import time
from dataclasses import dataclass

from fastapi import WebSocket
from starlette.concurrency import run_in_threadpool
from starlette.websockets import WebSocketDisconnect

from backend.database import SessionLocal
from backend.models import AppDevice, AppEvent, StaffUser
from backend.services import app_events
from backend.services.app_devices import find_active_device, touch_device

logger = logging.getLogger(__name__)

AUTH_TIMEOUT = 5.0            # segundos para recibir el primer mensaje
POLL_EVERY = 0.25             # cada cuánto mira si hay eventos nuevos
PING_EVERY = 30.0
REVOKE_CHECK_EVERY = 2.0      # cada cuánto comprueba que el móvil sigue autorizado
MAX_PER_PERSON = 50
BATCH = 500
CLOSE_UNAUTHORIZED = 4401
CLOSE_TOO_MANY = 4429
MAX_TOKEN_LENGTH = 200
MAX_MESSAGE_BYTES = 1024      # lo que la app manda (auth, pong) es diminuto
MAX_AUTHENTICATING = 100      # conexiones a la vez esperando su primer mensaje
CLOSE_TOO_BIG = 1009
CLOSE_NO_PONG = 1011

_authenticating = 0
_open: dict[int, int] = {}    # conexiones abiertas por persona (0 = el dueño)


@dataclass(frozen=True)
class Session:
    device_id: int
    person: int               # id de la persona del equipo, 0 si es el dueño
    last_seq: int


def _authenticate(first: object) -> Session | None:
    """El mensaje `{"type": "auth", "token", "last_seq"}`: devuelve la sesión o nada si no vale."""
    if not isinstance(first, dict) or first.get("type") != "auth":
        return None
    token, last_seq = first.get("token"), first.get("last_seq", 0)
    if not isinstance(token, str) or not 0 < len(token) <= MAX_TOKEN_LENGTH:
        return None
    if isinstance(last_seq, bool) or not isinstance(last_seq, int) or not 0 <= last_seq <= app_events.MAX_SEQ:
        return None
    with SessionLocal() as db:
        device = find_active_device(db, token)
        if device is None or not _person_exists(db, device):
            return None
        touch_device(db, device)
        return Session(device.id, device.staff_user_id or 0, last_seq)


def _person_exists(db, device: AppDevice) -> bool:
    return device.staff_user_id is None or db.get(StaffUser, device.staff_user_id) is not None


def _still_authorized(device_id: int) -> bool:
    with SessionLocal() as db:
        device = db.get(AppDevice, device_id)
        return device is not None and device.revoked_at is None and _person_exists(db, device)


def _bounds() -> tuple[int, int]:
    """El primer y el último seq guardados (0, 0 si no hay ninguno)."""
    from sqlalchemy import func
    with SessionLocal() as db:
        low, high = db.query(func.min(AppEvent.seq), func.max(AppEvent.seq)).one()
        return low or 0, high or 0


def _events_after(seq: int) -> list[dict]:
    with SessionLocal() as db:
        rows = db.query(AppEvent).filter(AppEvent.seq > seq).order_by(AppEvent.seq).limit(BATCH).all()
        return [app_events.as_event(row) for row in rows]


async def _drain(websocket: WebSocket, seen: dict) -> None:
    """Lee lo que mande la app (los «pong») para notar cuándo se va; un mensaje grande la corta."""
    try:
        while True:
            text = await websocket.receive_text()
            seen["at"] = time.monotonic()
            if len(text) > MAX_MESSAGE_BYTES:
                await websocket.close(code=CLOSE_TOO_BIG)
                return
    except (WebSocketDisconnect, RuntimeError):
        return


async def _first_message(websocket: WebSocket) -> object:
    try:
        text = await asyncio.wait_for(websocket.receive_text(), AUTH_TIMEOUT)
        return json.loads(text) if len(text) <= MAX_MESSAGE_BYTES else None
    except (asyncio.TimeoutError, WebSocketDisconnect, ValueError, RuntimeError, KeyError):
        return None


async def _catch_up(websocket: WebSocket, sent: int) -> int:
    """Manda lo pendiente. Si lo pedido ya no está (o viene de otro servidor), manda `reset` y sigue desde el final."""
    low, high = await run_in_threadpool(_bounds)
    if sent > high or (high and sent < low - 1):
        await websocket.send_json({"type": "reset", "seq": high})
        return high
    while True:
        batch = await run_in_threadpool(_events_after, sent)
        for event in batch:
            await websocket.send_json(event)
        if len(batch) < BATCH:
            return batch[-1]["seq"] if batch else sent
        sent = batch[-1]["seq"]


async def _serve(websocket: WebSocket, session: Session) -> None:
    sent = await _catch_up(websocket, session.last_seq)
    seen = {"at": time.monotonic()}
    reader = asyncio.create_task(_drain(websocket, seen))
    next_ping = time.monotonic() + PING_EVERY
    next_check = time.monotonic() + REVOKE_CHECK_EVERY
    try:
        while not reader.done():
            await asyncio.sleep(POLL_EVERY)
            now = time.monotonic()
            if now >= next_check:
                next_check = now + REVOKE_CHECK_EVERY
                if not await run_in_threadpool(_still_authorized, session.device_id):
                    await websocket.close(code=CLOSE_UNAUTHORIZED)
                    return
            if app_events.latest_seq() > sent:
                sent = await _catch_up(websocket, sent)
            if now - seen["at"] > PING_EVERY * 2 + POLL_EVERY:  # ni pong ni nada: conexión muerta
                await websocket.close(code=CLOSE_NO_PONG)
                return
            if now >= next_ping:
                next_ping = now + PING_EVERY
                await websocket.send_json({"type": "ping"})
    finally:
        reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)


async def handle(websocket: WebSocket) -> None:
    global _authenticating
    await websocket.accept()
    if _authenticating >= MAX_AUTHENTICATING:
        await websocket.close(code=CLOSE_TOO_MANY)
        return
    _authenticating += 1
    try:
        session = await run_in_threadpool(_authenticate, await _first_message(websocket))
    finally:
        _authenticating -= 1
    if session is None:
        await websocket.close(code=CLOSE_UNAUTHORIZED)
        return
    if _open.get(session.person, 0) >= MAX_PER_PERSON:
        await websocket.close(code=CLOSE_TOO_MANY)
        return
    _open[session.person] = _open.get(session.person, 0) + 1
    try:
        await _serve(websocket, session)
    except (WebSocketDisconnect, RuntimeError):
        pass  # la app se fue: no es un error
    finally:
        _open[session.person] -= 1
        if _open[session.person] <= 0:
            del _open[session.person]
