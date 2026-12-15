"""Rutas HTTP y WebSocket para llamadas WebRTC desde la web al panel."""
import re

from fastapi.responses import FileResponse
from fastapi import APIRouter, Depends, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import SessionLocal, get_db
from backend.models import SiteSettings, WebCallLog
from backend.services.auth import verify_admin_token, verify_panel_token
from backend.services.rate_limit import check_rate_limit
from backend.services import web_call_log
from backend.services import turn
from backend.services.web_calls import hub

router = APIRouter(tags=["calls"])


VISITOR_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{16,40}$")


class WebCallCreateIn(BaseModel):
    caller_name: str = ""
    phone: str = ""
    visitor_id: str = ""


class WebCallConfigIn(BaseModel):
    web_calls_enabled: bool


def is_web_calls_enabled(db: Session) -> bool:
    cfg = db.get(SiteSettings, 1)
    return bool(cfg.web_calls_enabled) if cfg is not None else True


@router.get("/api/calls/status")
def get_calls_status(db: Session = Depends(get_db)):
    return {
        "enabled": is_web_calls_enabled(db),
        "admin_online": hub.has_admin_online(),
    }


@router.post("/api/calls/web")
async def create_web_call(payload: WebCallCreateIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "web_call_create", max_requests=10, window_seconds=60)
    if not is_web_calls_enabled(db):
        raise HTTPException(status_code=404, detail="Las llamadas web están apagadas.")
    await hub.prune_expired()
    visitor_id = payload.visitor_id if VISITOR_ID_PATTERN.match(payload.visitor_id) else ""
    call = hub.create_call(caller_name=payload.caller_name, phone=payload.phone)
    call.visitor_id = visitor_id
    web_call_log.log_created(call.call_id, call.caller_name, call.phone, visitor_id)
    await hub.notify_admins({"type": "incoming_call", "call": call.summary()})
    return {
        "call_id": call.call_id,
        "client_token": call.client_token,
        "ice_servers": await turn.get_ice_servers(),
    }


@router.get("/api/admin/calls/config")
def get_admin_calls_config(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return {"web_calls_enabled": is_web_calls_enabled(db), "turn_configured": turn.turn_configured()}


@router.put("/api/admin/calls/config")
def update_admin_calls_config(
    payload: WebCallConfigIn,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cfg = db.get(SiteSettings, 1)
    if cfg is None:
        cfg = SiteSettings(id=1, web_calls_enabled=payload.web_calls_enabled)
        db.add(cfg)
    else:
        cfg.web_calls_enabled = payload.web_calls_enabled
    db.commit()
    return {"web_calls_enabled": bool(cfg.web_calls_enabled)}


@router.get("/api/admin/calls/log")
def get_calls_log(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    calls = web_call_log.list_logs(db)
    for entry in calls:
        entry["visitor_online"] = hub.is_visitor_online(entry.pop("visitor_id"))
    return {"calls": calls}


@router.get("/api/admin/calls/ice")
async def get_admin_ice_servers(_: str = Depends(verify_admin_token)):
    return {"ice_servers": await turn.get_ice_servers()}


@router.put("/api/admin/calls/{call_id}/recording")
async def upload_recording(
    call_id: str,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = db.scalar(select(WebCallLog).where(WebCallLog.call_id == call_id))
    if row is None or row.answered_at is None:
        raise HTTPException(status_code=404, detail="Llamada no encontrada.")
    mime = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
    extension = web_call_log.RECORDING_EXTENSIONS.get(mime)
    if extension is None:
        raise HTTPException(status_code=415, detail="Formato de audio no admitido.")
    declared = int(request.headers.get("content-length") or 0)
    if declared > web_call_log.MAX_RECORDING_BYTES:
        raise HTTPException(status_code=413, detail="La grabación es demasiado grande.")
    body = await request.body()
    if not body or len(body) > web_call_log.MAX_RECORDING_BYTES:
        raise HTTPException(status_code=413, detail="La grabación está vacía o es demasiado grande.")
    name = f"{row.id}.{extension}"
    (web_call_log.recordings_path() / name).write_bytes(body)
    row.recording_file = name
    row.recording_mime = mime
    db.commit()
    return {"ok": True, "size": len(body)}


@router.get("/api/admin/calls/{log_id}/recording")
def get_recording(log_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    row = db.get(WebCallLog, log_id)
    if row is None or not row.recording_file:
        raise HTTPException(status_code=404, detail="Esta llamada no tiene grabación.")
    path = web_call_log.recordings_path() / row.recording_file
    if not path.is_file():
        raise HTTPException(status_code=404, detail="El archivo de la grabación ya no existe.")
    return FileResponse(path, media_type=row.recording_mime or "audio/webm")


@router.delete("/api/admin/calls/{log_id}")
def delete_call_log(log_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    if not web_call_log.delete_log(db, log_id):
        raise HTTPException(status_code=404, detail="Llamada no encontrada.")
    return {"ok": True}


@router.websocket("/api/calls/ws/{call_id}")
async def client_call_ws(websocket: WebSocket, call_id: str, token: str = ""):
    call = hub.verify_client(call_id, token)
    if call is None or call.state == "ended":
        await websocket.close(code=4403)
        return
    await websocket.accept()
    call.client_ws = websocket
    await hub.client_connected(call)
    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict):
                await hub.relay_from_client(call_id, data)
    except WebSocketDisconnect:
        await hub.end_call(call_id, reason="client_disconnected")
    except Exception:
        await hub.end_call(call_id, reason="client_error")


@router.websocket("/api/calls/presence")
async def visitor_presence_ws(websocket: WebSocket, visitor: str = ""):
    if not VISITOR_ID_PATTERN.match(visitor):
        await websocket.close(code=4400)
        return
    with SessionLocal() as db:
        enabled = is_web_calls_enabled(db)
    if not enabled:
        await websocket.close(code=4404)
        return
    await websocket.accept()
    hub.register_presence(visitor, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict) and data.get("type") == "decline":
                call = hub.calls.get(str(data.get("call_id") or ""))
                if call is not None and call.visitor_id == visitor and call.outbound and call.state == "ringing":
                    await hub.end_call(call.call_id, reason="rejected")
    except Exception:
        pass
    finally:
        hub.unregister_presence(visitor, websocket)


@router.websocket("/api/admin/calls/ws")
async def admin_call_ws(websocket: WebSocket, token: str = ""):
    with SessionLocal() as db:
        author = verify_panel_token(token, db)
    if author is None:
        await websocket.close(code=4401)
        return
    await websocket.accept()
    await hub.register_admin(websocket, author)
    try:
        while True:
            data = await websocket.receive_json()
            if not isinstance(data, dict):
                continue
            kind = data.get("type")
            if kind == "call_visitor":
                with SessionLocal() as db:
                    contact = web_call_log.visitor_contact(db, data.get("log_id"))
                if contact is None:
                    await websocket.send_json({"type": "visitor_offline"})
                    continue
                visitor_id, name, phone = contact
                await hub.start_outbound(websocket, visitor_id, name, phone, await turn.get_ice_servers())
                continue
            call_id = str(data.get("call_id") or "")
            if not call_id:
                continue
            if kind == "accept":
                await hub.accept_call(call_id, websocket, author)
            else:
                await hub.relay_from_admin(call_id, websocket, data)
    except WebSocketDisconnect:
        await hub.unregister_admin(websocket)
    except Exception:
        await hub.unregister_admin(websocket)
