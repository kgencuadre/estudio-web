"""Señalización WebRTC en memoria para llamadas desde la web hacia el panel."""
from __future__ import annotations

import asyncio
import hmac
import secrets
import time
from dataclasses import dataclass, field
from typing import Literal

from fastapi import WebSocket

from backend.services import web_call_log

CallState = Literal["ringing", "active", "ended"]

from backend.services.turn import DEFAULT_ICE_SERVERS, get_ice_servers  # noqa: E402,F401


@dataclass
class CallSession:
    call_id: str
    client_token: str
    caller_name: str
    phone: str
    state: CallState = "ringing"
    created_at: float = field(default_factory=time.time)
    ended_at: float = 0.0
    answered_by: str = ""
    client_ws: WebSocket | None = None
    admin_ws: WebSocket | None = None
    pending_offer: dict | None = None
    pending_client_ice: list[dict] = field(default_factory=list)
    outbound: bool = False
    visitor_id: str = ""

    def summary(self) -> dict:
        return {
            "call_id": self.call_id,
            "caller_name": self.caller_name,
            "phone": self.phone,
            "state": self.state,
            "created_at": self.created_at,
        }


async def _safe_send(ws: WebSocket | None, payload: dict) -> bool:
    if ws is None:
        return False
    try:
        await ws.send_json(payload)
        return True
    except Exception:
        return False


class WebCallHub:
    """Coordina llamadas activas y sockets de señalización en un solo proceso."""

    def __init__(self, ring_ttl_seconds: float = 60.0) -> None:
        self.ring_ttl_seconds = ring_ttl_seconds
        self.calls: dict[str, CallSession] = {}
        self.admin_sockets: dict[WebSocket, str] = {}
        self.presence: dict[str, WebSocket] = {}

    def has_admin_online(self) -> bool:
        return len(self.admin_sockets) > 0

    def reset(self) -> None:
        self.calls.clear()
        self.admin_sockets.clear()
        self.presence.clear()

    async def prune_expired(self) -> None:
        now = time.time()
        to_remove: list[str] = []
        for call_id, call in list(self.calls.items()):
            if call.state == "ringing" and (now - call.created_at) > self.ring_ttl_seconds:
                await self.end_call(call_id, reason="timeout")
            elif call.state == "ended" and call.ended_at and (now - call.ended_at) > 300:
                to_remove.append(call_id)
        for call_id in to_remove:
            self.calls.pop(call_id, None)

    def is_visitor_online(self, visitor_id: str) -> bool:
        return bool(visitor_id) and visitor_id in self.presence

    def register_presence(self, visitor_id: str, ws: WebSocket) -> None:
        self.presence[visitor_id] = ws

    def unregister_presence(self, visitor_id: str, ws: WebSocket) -> None:
        if self.presence.get(visitor_id) is ws:
            self.presence.pop(visitor_id, None)

    async def start_outbound(
        self, admin_ws: WebSocket, visitor_id: str, caller_name: str, phone: str, ice_servers: list[dict]
    ) -> CallSession | None:
        """El panel llama a un visitante que sigue en la web: él ve aceptar o rechazar."""
        visitor_ws = self.presence.get(visitor_id)
        if visitor_ws is None:
            await _safe_send(admin_ws, {"type": "visitor_offline"})
            return None
        call = self.create_call(caller_name=caller_name, phone=phone)
        call.outbound = True
        call.visitor_id = visitor_id
        call.admin_ws = admin_ws
        call.answered_by = self.admin_sockets.get(admin_ws, "")
        web_call_log.log_created(call.call_id, call.caller_name, call.phone, visitor_id, "saliente")
        invite = {
            "type": "invite",
            "call_id": call.call_id,
            "client_token": call.client_token,
            "ice_servers": ice_servers,
        }
        if not await _safe_send(visitor_ws, invite):
            self.presence.pop(visitor_id, None)
            await self.end_call(call.call_id, reason="timeout")
            await _safe_send(admin_ws, {"type": "visitor_offline"})
            return None
        await _safe_send(admin_ws, {"type": "outbound_started", "call": call.summary()})
        asyncio.create_task(self._expire_ringing(call.call_id))
        return call

    async def _expire_ringing(self, call_id: str) -> None:
        await asyncio.sleep(self.ring_ttl_seconds)
        call = self.calls.get(call_id)
        if call is not None and call.state == "ringing":
            await self.end_call(call_id, reason="timeout")

    async def client_connected(self, call: CallSession) -> None:
        """En una llamada saliente, abrir la conexión es aceptar la invitación."""
        if not call.outbound or call.state != "ringing":
            return
        call.state = "active"
        web_call_log.log_answered(call.call_id, call.answered_by)
        await _safe_send(call.client_ws, {"type": "accepted", "call_id": call.call_id})
        await _safe_send(call.admin_ws, {"type": "accepted", "call_id": call.call_id})

    def create_call(self, caller_name: str = "", phone: str = "") -> CallSession:
        call_id = secrets.token_urlsafe(9)
        client_token = secrets.token_urlsafe(18)
        clean_name = " ".join((caller_name or "").split())[:80] or "Visitante web"
        clean_phone = " ".join((phone or "").split())[:40]
        call = CallSession(
            call_id=call_id,
            client_token=client_token,
            caller_name=clean_name,
            phone=clean_phone,
        )
        self.calls[call_id] = call
        return call

    def verify_client(self, call_id: str, token: str) -> CallSession | None:
        call = self.calls.get(call_id)
        if call is None or not token:
            return None
        if not hmac.compare_digest(call.client_token, token):
            return None
        return call

    async def notify_admins(self, payload: dict, exclude: WebSocket | None = None) -> None:
        dead: list[WebSocket] = []
        for ws in list(self.admin_sockets):
            if ws is exclude:
                continue
            ok = await _safe_send(ws, payload)
            if not ok:
                dead.append(ws)
        for ws in dead:
            self.admin_sockets.pop(ws, None)

    async def register_admin(self, ws: WebSocket, author: str) -> None:
        await self.prune_expired()
        self.admin_sockets[ws] = author
        ringing = [c.summary() for c in self.calls.values() if c.state == "ringing" and not c.outbound]
        await _safe_send(ws, {"type": "active_calls", "calls": ringing})

    async def unregister_admin(self, ws: WebSocket) -> None:
        self.admin_sockets.pop(ws, None)
        for call_id, call in list(self.calls.items()):
            if call.admin_ws is ws and (call.state == "active" or call.outbound):
                await self.end_call(call_id, reason="admin_disconnected")

    async def accept_call(self, call_id: str, admin_ws: WebSocket, author: str) -> bool:
        await self.prune_expired()
        call = self.calls.get(call_id)
        if call is None or call.state != "ringing" or call.outbound:
            await _safe_send(admin_ws, {"type": "call_unavailable", "call_id": call_id})
            return False
        call.state = "active"
        call.admin_ws = admin_ws
        call.answered_by = author
        web_call_log.log_answered(call_id, author)
        await _safe_send(call.client_ws, {"type": "accepted", "call_id": call_id})
        if call.pending_offer is not None:
            await _safe_send(admin_ws, {"type": "offer", "call_id": call_id, "sdp": call.pending_offer})
            call.pending_offer = None
        for ice in call.pending_client_ice:
            await _safe_send(admin_ws, {"type": "ice", "call_id": call_id, "candidate": ice})
        call.pending_client_ice.clear()
        await self.notify_admins({"type": "call_claimed", "call_id": call_id, "answered_by": author}, exclude=admin_ws)
        return True

    async def end_call(self, call_id: str, reason: str = "hangup") -> None:
        call = self.calls.get(call_id)
        if call is None or call.state == "ended":
            return
        call.state = "ended"
        call.ended_at = time.time()
        web_call_log.log_ended(call_id, reason)
        payload = {"type": "ended", "call_id": call_id, "reason": reason}
        await _safe_send(call.client_ws, payload)
        await _safe_send(call.admin_ws, payload)
        await self.notify_admins({"type": "call_ended", "call_id": call_id, "reason": reason}, exclude=call.admin_ws)
        if call.outbound:
            await _safe_send(self.presence.get(call.visitor_id), {"type": "invite_ended", "call_id": call_id})

    async def relay_from_client(self, call_id: str, data: dict) -> None:
        call = self.calls.get(call_id)
        if call is None or call.state == "ended":
            return
        kind = data.get("type")
        if kind == "hangup":
            await self.end_call(call_id, reason="rejected" if call.state == "ringing" and call.outbound else "client_hangup")
            return
        if kind == "offer":
            sdp = data.get("sdp")
            if not sdp:
                return
            if call.state == "active" and call.admin_ws is not None:
                await _safe_send(call.admin_ws, {"type": "offer", "call_id": call_id, "sdp": sdp})
            else:
                call.pending_offer = sdp
            return
        if kind == "ice":
            candidate = data.get("candidate")
            if not candidate:
                return
            if call.state == "active" and call.admin_ws is not None:
                await _safe_send(call.admin_ws, {"type": "ice", "call_id": call_id, "candidate": candidate})
            elif len(call.pending_client_ice) < 50:
                call.pending_client_ice.append(candidate)

    async def relay_from_admin(self, call_id: str, admin_ws: WebSocket, data: dict) -> None:
        call = self.calls.get(call_id)
        if call is None or call.state == "ended":
            return
        kind = data.get("type")
        if kind == "reject":
            if call.state == "ringing":
                await self.end_call(call_id, reason="rejected")
            return
        if kind == "hangup":
            if call.admin_ws is admin_ws or call.state == "ringing":
                await self.end_call(call_id, reason="admin_hangup")
            return
        if call.admin_ws is not admin_ws or call.state != "active":
            return
        if kind == "answer":
            sdp = data.get("sdp")
            if sdp:
                await _safe_send(call.client_ws, {"type": "answer", "call_id": call_id, "sdp": sdp})
        elif kind == "ice":
            candidate = data.get("candidate")
            if candidate:
                await _safe_send(call.client_ws, {"type": "ice", "call_id": call_id, "candidate": candidate})


hub = WebCallHub()
