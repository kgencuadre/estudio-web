"""Pruebas de llamadas WebRTC desde la web hacia el panel (apagables)."""
import pytest

from backend.services.web_calls import hub


@pytest.fixture(autouse=True)
def _reset_call_hub():
    hub.reset()
    yield
    hub.reset()


def test_web_calls_toggle_and_studio_flag(client, auth):
    # Por defecto encendidas
    status_res = client.get("/api/calls/status")
    assert status_res.status_code == 200
    assert status_res.json()["enabled"] is True

    studio = client.get("/api/studio").json()
    assert studio["content"]["web_calls_enabled"] is True

    # Apagar desde ajustes
    off = client.put("/api/admin/calls/config", headers=auth, json={"web_calls_enabled": False})
    assert off.status_code == 200
    assert off.json()["web_calls_enabled"] is False

    assert client.get("/api/calls/status").json()["enabled"] is False
    assert client.get("/api/studio").json()["content"]["web_calls_enabled"] is False

    # Con llamadas apagadas, crear llamada devuelve 404 controlado
    blocked = client.post("/api/calls/web", json={"caller_name": "Ana", "phone": "+56911112222"})
    assert blocked.status_code == 404

    # Encender de nuevo
    on = client.put("/api/admin/calls/config", headers=auth, json={"web_calls_enabled": True})
    assert on.status_code == 200
    assert on.json()["web_calls_enabled"] is True


def test_web_call_signaling_and_reject(client, auth):
    admin_token = auth["Authorization"].removeprefix("Bearer ").strip()

    with client.websocket_connect(f"/api/admin/calls/ws?token={admin_token}") as admin_ws:
        init_msg = admin_ws.receive_json()
        assert init_msg == {"type": "active_calls", "calls": []}
        assert client.get("/api/calls/status").json()["admin_online"] is True

        created = client.post("/api/calls/web", json={"caller_name": "Sofía", "phone": "+56 9 1234 5678"})
        assert created.status_code == 200
        call_data = created.json()
        call_id = call_data["call_id"]
        client_token = call_data["client_token"]

        ring = admin_ws.receive_json()
        assert ring["type"] == "incoming_call"
        assert ring["call"]["call_id"] == call_id
        assert ring["call"]["caller_name"] == "Sofía"

        with client.websocket_connect(f"/api/calls/ws/{call_id}?token={client_token}") as client_ws:
            client_ws.send_json({"type": "offer", "sdp": {"type": "offer", "sdp": "v=0-offer"}})
            client_ws.send_json({"type": "ice", "candidate": {"candidate": "cand-1"}})

            admin_ws.send_json({"type": "accept", "call_id": call_id})

            assert client_ws.receive_json() == {"type": "accepted", "call_id": call_id}
            assert admin_ws.receive_json() == {"type": "offer", "call_id": call_id, "sdp": {"type": "offer", "sdp": "v=0-offer"}}
            assert admin_ws.receive_json() == {"type": "ice", "call_id": call_id, "candidate": {"candidate": "cand-1"}}

            admin_ws.send_json({"type": "answer", "call_id": call_id, "sdp": {"type": "answer", "sdp": "v=0-answer"}})
            assert client_ws.receive_json() == {"type": "answer", "call_id": call_id, "sdp": {"type": "answer", "sdp": "v=0-answer"}}

            client_ws.send_json({"type": "hangup"})
            ended = client_ws.receive_json()
            assert ended["type"] == "ended"
            assert ended["reason"] == "client_hangup"
            assert admin_ws.receive_json() == {"type": "ended", "call_id": call_id, "reason": "client_hangup"}

        # Segunda llamada: rechazada por admin
        created2 = client.post("/api/calls/web", json={"caller_name": "Lucas"})
        call_id2 = created2.json()["call_id"]
        token2 = created2.json()["client_token"]
        ring2 = admin_ws.receive_json()
        assert ring2["call"]["call_id"] == call_id2

        with client.websocket_connect(f"/api/calls/ws/{call_id2}?token={token2}") as client_ws2:
            admin_ws.send_json({"type": "reject", "call_id": call_id2})
            rejected = client_ws2.receive_json()
            assert rejected == {"type": "ended", "call_id": call_id2, "reason": "rejected"}


def test_call_log_and_recording(client, auth):
    admin_token = auth["Authorization"].removeprefix("Bearer ").strip()
    with client.websocket_connect(f"/api/admin/calls/ws?token={admin_token}") as admin_ws:
        admin_ws.receive_json()
        created = client.post("/api/calls/web", json={"caller_name": "Marta", "phone": "+56 9 8888 7777"}).json()
        admin_ws.receive_json()
        call_id = created["call_id"]

        # Sonando: aún no se puede subir grabación
        early = client.put(f"/api/admin/calls/{call_id}/recording", headers={**auth, "Content-Type": "audio/webm"}, content=b"x")
        assert early.status_code == 404

        with client.websocket_connect(f"/api/calls/ws/{call_id}?token={created['client_token']}") as client_ws:
            admin_ws.send_json({"type": "accept", "call_id": call_id})
            client_ws.receive_json()
            client_ws.send_json({"type": "hangup"})
            client_ws.receive_json()

    audio = b"RIFF-fake-audio-bytes"
    bad = client.put(f"/api/admin/calls/{call_id}/recording", headers={**auth, "Content-Type": "text/plain"}, content=audio)
    assert bad.status_code == 415
    sin_permiso = client.put(f"/api/admin/calls/{call_id}/recording", headers={"Content-Type": "audio/webm"}, content=audio)
    assert sin_permiso.status_code in (401, 403)
    ok = client.put(f"/api/admin/calls/{call_id}/recording", headers={**auth, "Content-Type": "audio/webm;codecs=opus"}, content=audio)
    assert ok.status_code == 200 and ok.json()["size"] == len(audio)

    calls = client.get("/api/admin/calls/log", headers=auth).json()["calls"]
    entry = next(c for c in calls if c["call_id"] == call_id)
    assert entry["caller_name"] == "Marta" and entry["outcome"] == "contestada" and entry["has_recording"] is True
    assert client.get("/api/admin/calls/log").status_code in (401, 403)

    played = client.get(f"/api/admin/calls/{entry['id']}/recording", headers=auth)
    assert played.status_code == 200 and played.content == audio and played.headers["content-type"].startswith("audio/webm")
    assert client.get(f"/api/admin/calls/{entry['id']}/recording").status_code in (401, 403)

    deleted = client.delete(f"/api/admin/calls/{entry['id']}", headers=auth)
    assert deleted.status_code == 200
    assert client.get(f"/api/admin/calls/{entry['id']}/recording", headers=auth).status_code == 404


def test_missed_and_rejected_calls_are_logged(client, auth):
    admin_token = auth["Authorization"].removeprefix("Bearer ").strip()
    with client.websocket_connect(f"/api/admin/calls/ws?token={admin_token}") as admin_ws:
        admin_ws.receive_json()
        created = client.post("/api/calls/web", json={"caller_name": "Rechazado"}).json()
        admin_ws.receive_json()
        with client.websocket_connect(f"/api/calls/ws/{created['call_id']}?token={created['client_token']}") as client_ws:
            admin_ws.send_json({"type": "reject", "call_id": created["call_id"]})
            client_ws.receive_json()
        perdida = client.post("/api/calls/web", json={"caller_name": "Colgó antes"}).json()
        admin_ws.receive_json()
        with client.websocket_connect(f"/api/calls/ws/{perdida['call_id']}?token={perdida['client_token']}") as client_ws:
            client_ws.send_json({"type": "hangup"})
            client_ws.receive_json()
    outcomes = {c["caller_name"]: c["outcome"] for c in client.get("/api/admin/calls/log", headers=auth).json()["calls"]}
    assert outcomes["Rechazado"] == "rechazada"
    assert outcomes["Colgó antes"] == "perdida"
