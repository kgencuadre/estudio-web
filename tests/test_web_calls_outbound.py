import httpx
import pytest

from backend.config import settings
from backend.services import turn

VISITOR = "visitante-prueba-0001"


def _token(auth):
    return auth["Authorization"].removeprefix("Bearer ").strip()


LOG_ID = 1


def _logged_visitor_call(client):
    created = client.post("/api/calls/web", json={"caller_name": "Ana", "phone": "123", "visitor_id": VISITOR}).json()
    return created["call_id"]


def test_log_marks_visitor_online_only_while_present(client, auth):
    _logged_visitor_call(client)
    before = client.get("/api/admin/calls/log", headers=auth).json()["calls"][0]
    assert before["visitor_online"] is False and "visitor_id" not in before
    with client.websocket_connect(f"/api/calls/presence?visitor={VISITOR}"):
        during = client.get("/api/admin/calls/log", headers=auth).json()["calls"][0]
        assert during["visitor_online"] is True
    after = client.get("/api/admin/calls/log", headers=auth).json()["calls"][0]
    assert after["visitor_online"] is False


def test_presence_rejects_bad_visitor_id(client):
    with pytest.raises(Exception):
        with client.websocket_connect("/api/calls/presence?visitor=corto"):
            pass


def test_outbound_call_accepted_by_visitor(client, auth):
    _logged_visitor_call(client)
    with client.websocket_connect(f"/api/admin/calls/ws?token={_token(auth)}") as admin_ws:
        admin_ws.receive_json()
        with client.websocket_connect(f"/api/calls/presence?visitor={VISITOR}") as presence:
            admin_ws.send_json({"type": "call_visitor", "log_id": LOG_ID})
            invite = presence.receive_json()
            assert invite["type"] == "invite" and invite["ice_servers"]
            started = admin_ws.receive_json()
            assert started["type"] == "outbound_started" and started["call"]["call_id"] == invite["call_id"]
            with client.websocket_connect(f"/api/calls/ws/{invite['call_id']}?token={invite['client_token']}") as call_ws:
                assert call_ws.receive_json()["type"] == "accepted"
                assert admin_ws.receive_json()["type"] == "accepted"
                call_ws.send_json({"type": "offer", "sdp": {"type": "offer", "sdp": "x"}})
                assert admin_ws.receive_json()["type"] == "offer"
                admin_ws.send_json({"type": "answer", "call_id": invite["call_id"], "sdp": {"type": "answer", "sdp": "y"}})
                assert call_ws.receive_json()["type"] == "answer"
    calls = client.get("/api/admin/calls/log", headers=auth).json()["calls"]
    outbound = next(c for c in calls if c["direction"] == "saliente")
    assert outbound["outcome"] == "contestada" and outbound["caller_name"] == "Ana"


def test_outbound_call_declined_by_visitor(client, auth):
    _logged_visitor_call(client)
    with client.websocket_connect(f"/api/admin/calls/ws?token={_token(auth)}") as admin_ws:
        admin_ws.receive_json()
        with client.websocket_connect(f"/api/calls/presence?visitor={VISITOR}") as presence:
            admin_ws.send_json({"type": "call_visitor", "log_id": LOG_ID})
            invite = presence.receive_json()
            admin_ws.receive_json()
            presence.send_json({"type": "decline", "call_id": invite["call_id"]})
            ended = admin_ws.receive_json()
            assert ended["type"] == "ended" and ended["reason"] == "rejected"
    outbound = next(c for c in client.get("/api/admin/calls/log", headers=auth).json()["calls"] if c["direction"] == "saliente")
    assert outbound["outcome"] == "rechazada"


def test_outbound_to_offline_visitor_is_reported(client, auth):
    _logged_visitor_call(client)
    with client.websocket_connect(f"/api/admin/calls/ws?token={_token(auth)}") as admin_ws:
        admin_ws.receive_json()
        admin_ws.send_json({"type": "call_visitor", "log_id": LOG_ID})
        assert admin_ws.receive_json()["type"] == "visitor_offline"


def test_outbound_call_cannot_be_taken_as_incoming(client, auth):
    _logged_visitor_call(client)
    with client.websocket_connect(f"/api/admin/calls/ws?token={_token(auth)}") as admin_ws:
        admin_ws.receive_json()
        with client.websocket_connect(f"/api/calls/presence?visitor={VISITOR}") as presence:
            admin_ws.send_json({"type": "call_visitor", "log_id": LOG_ID})
            invite = presence.receive_json()
            admin_ws.receive_json()
            admin_ws.send_json({"type": "accept", "call_id": invite["call_id"]})
            assert admin_ws.receive_json()["type"] == "call_unavailable"


def test_ice_servers_without_cloudflare_are_stun_only(client, auth, monkeypatch):
    monkeypatch.setattr(settings, "CLOUDFLARE_TURN_KEY_ID", "")
    turn.reset_cache()
    body = client.get("/api/admin/calls/ice", headers=auth).json()
    assert body["ice_servers"] == turn.DEFAULT_ICE_SERVERS
    assert client.get("/api/admin/calls/config", headers=auth).json()["turn_configured"] is False
    assert client.get("/api/admin/calls/ice").status_code in (401, 403)


@pytest.mark.anyio
async def test_cloudflare_turn_credentials_are_requested_and_cached(monkeypatch):
    monkeypatch.setattr(settings, "CLOUDFLARE_TURN_KEY_ID", "llave-prueba")
    monkeypatch.setattr(settings, "CLOUDFLARE_TURN_API_TOKEN", "token-prueba")
    turn.reset_cache()
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"iceServers": {"urls": ["stun:a:3478", "turn:a:3478?transport=udp"], "username": "u", "credential": "c"}})

    transport = httpx.MockTransport(handler)
    real_client = httpx.AsyncClient
    monkeypatch.setattr(turn.httpx, "AsyncClient", lambda **kw: real_client(transport=transport, **kw))
    first = await turn.get_ice_servers()
    second = await turn.get_ice_servers()
    assert first == second and first[0]["username"] == "u"
    assert len(seen) == 1
    assert seen[0].headers["authorization"] == "Bearer token-prueba"
    assert "llave-prueba" in str(seen[0].url)
    turn.reset_cache()


@pytest.mark.anyio
async def test_cloudflare_failure_falls_back_to_stun(monkeypatch):
    monkeypatch.setattr(settings, "CLOUDFLARE_TURN_KEY_ID", "llave-prueba")
    monkeypatch.setattr(settings, "CLOUDFLARE_TURN_API_TOKEN", "token-prueba")
    turn.reset_cache()
    transport = httpx.MockTransport(lambda request: httpx.Response(500))
    real_client = httpx.AsyncClient
    monkeypatch.setattr(turn.httpx, "AsyncClient", lambda **kw: real_client(transport=transport, **kw))
    assert await turn.get_ice_servers() == turn.DEFAULT_ICE_SERVERS
    turn.reset_cache()


def test_outbound_with_unknown_log_entry_is_reported(client, auth):
    with client.websocket_connect(f"/api/admin/calls/ws?token={_token(auth)}") as admin_ws:
        admin_ws.receive_json()
        admin_ws.send_json({"type": "call_visitor", "log_id": 999})
        assert admin_ws.receive_json()["type"] == "visitor_offline"
