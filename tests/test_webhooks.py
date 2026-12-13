"""Avisos de WhatsApp e Instagram: solo entra lo firmado por Meta."""
import hashlib
import hmac
import json

import httpx
import pytest

from backend.config import settings

SECRET = "secreto-meta-de-prueba"


@pytest.fixture
def queued(monkeypatch):
    """Recoge lo que cada webhook habría pasado a la cola de respuesta."""
    received = []

    async def fake_dispatch(**message):
        received.append(message)
        return True

    for router in ("whatsapp", "instagram"):
        monkeypatch.setattr(f"backend.routers.{router}.buffer_and_dispatch_webhook", fake_dispatch)
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", SECRET)
    monkeypatch.setattr(settings, "INSTAGRAM_APP_SECRET", SECRET)
    monkeypatch.setattr(settings, "INSTAGRAM_ACCESS_TOKEN", "token-de-prueba")
    return received


def signed(client, url, payload):
    raw = json.dumps(payload).encode()
    signature = "sha256=" + hmac.new(SECRET.encode(), raw, hashlib.sha256).hexdigest()
    return client.post(url, content=raw, headers={"X-Hub-Signature-256": signature})


@pytest.mark.parametrize("channel", ["whatsapp", "instagram"])
def test_webhook_verification_needs_the_right_token(client, channel):
    query = {"hub.mode": "subscribe", "hub.verify_token": f"audit-{channel}-token", "hub.challenge": "42"}
    accepted = client.get(f"/api/{channel}/webhook", params=query)
    assert (accepted.status_code, accepted.text) == (200, "42")

    refused = client.get(f"/api/{channel}/webhook", params={**query, "hub.verify_token": "otro"})
    assert refused.status_code == 403


@pytest.mark.parametrize("channel", ["whatsapp", "instagram"])
def test_unsigned_webhook_is_rejected(client, queued, channel):
    response = client.post(f"/api/{channel}/webhook", json={"entry": []},
                           headers={"X-Hub-Signature-256": "sha256=mala"})
    assert response.status_code == 403
    assert queued == []


def test_whatsapp_messages_are_queued_by_type(client, queued):
    messages = [
        {"from": "56911111111", "id": "a", "type": "text", "text": {"body": " Hola "}},
        {"from": "56911111111", "id": "b", "type": "image"},
        {"from": "56911111111", "id": "c", "type": "audio"},
        {"from": "56911111111", "id": "d", "type": "sticker"},
        {"from": "", "id": "e", "type": "text", "text": {"body": "sin remitente"}},
        {"from": "56911111111", "id": "f", "type": "text", "text": {"body": "  "}},
    ]
    contacts = [{"wa_id": "56911111111", "profile": {"name": "Ana Prueba"}}]
    payload = {"entry": [{"changes": [{"value": {"contacts": contacts, "messages": messages}}]}]}

    response = signed(client, "/api/whatsapp/webhook", payload)

    assert response.json() == {"status": "ok", "processed": 3}
    assert [m["external_id"] for m in queued] == ["a", "b", "c"]
    assert queued[0]["user_message"] == "Hola"
    assert queued[0]["client_name"] == "Ana Prueba"


def test_instagram_messages_skip_echoes_and_name_attachments(client, queued):
    def event(mid, **message):
        return {"sender": {"id": "900"}, "message": {"mid": mid, **message}}

    events = [
        event("a", text="Hola"),
        event("eco", text="mía", is_echo=True),
        event("img", attachments=[{"type": "image"}]),
        event("aud", attachments=[{"type": "audio"}]),
        event("vid", attachments=[{"type": "video"}]),
        event("doc", attachments=[{"type": "file"}]),
        {"sender": {}, "message": {"text": "sin remitente"}},
    ]

    response = signed(client, "/api/instagram/webhook", {"object": "instagram", "entry": [{"messaging": events}]})

    assert response.json()["processed"] == 5
    assert [m["session_key"] for m in queued] == ["ig:900"] * 5
    assert "imagen" in queued[1]["user_message"]


def test_instagram_webhook_ignores_other_objects_and_bad_json(client, queued):
    assert signed(client, "/api/instagram/webhook", {"object": "page"}).json()["status"] == "ignored"

    raw = b"{no es json"
    signature = "sha256=" + hmac.new(SECRET.encode(), raw, hashlib.sha256).hexdigest()
    broken = client.post("/api/instagram/webhook", content=raw, headers={"X-Hub-Signature-256": signature})
    assert broken.status_code == 400


@pytest.mark.parametrize("missing", ["INSTAGRAM_APP_SECRET", "INSTAGRAM_ACCESS_TOKEN"])
def test_instagram_webhook_needs_full_configuration(client, queued, monkeypatch, missing):
    monkeypatch.setattr(settings, missing, "")
    assert client.post("/api/instagram/webhook", json={}).status_code == 503


def test_simulators_answer_without_sending_anything(client, auth):
    whatsapp = client.post("/api/whatsapp/simulate", headers=auth,
                           json={"phone": "56922222222", "name": "Ana", "message": "Hola"})
    instagram = client.post("/api/instagram/simulate", headers=auth,
                            json={"username": "@ana", "message": "Hola"})
    assert whatsapp.json()["reply"] and instagram.json()["reply"]


class _Recorder:
    def __init__(self, status=200, fail=False):
        self.requests = []
        self.status = status
        self.fail = fail

    def __call__(self, request):
        if self.fail:
            raise httpx.ConnectError("sin red", request=request)
        self.requests.append(request)
        return httpx.Response(self.status, json={"ok": True})


def _use_transport(monkeypatch, recorder):
    real = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(recorder), **kw))


def _conversation(channel, session_key, phone=""):
    from backend.database import SessionLocal
    from backend.models import Conversation

    with SessionLocal() as db:
        conv = Conversation(channel=channel, session_key=session_key, phone=phone)
        db.add(conv)
        db.commit()
        return conv.id


@pytest.mark.parametrize("channel,key,phone", [("whatsapp", "wa:56933333333", "56933333333"),
                                               ("instagram", "ig:12345", "")])
def test_manual_reply_goes_out_through_the_channel(client, auth, monkeypatch, channel, key, phone):
    recorder = _Recorder()
    _use_transport(monkeypatch, recorder)
    for name in ("WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "INSTAGRAM_ACCESS_TOKEN"):
        monkeypatch.setattr(settings, name, "valor-de-prueba")

    url = f"/api/admin/conversations/{_conversation(channel, key, phone)}/reply"
    response = client.post(url, headers=auth, json={"message": "Te esperamos"})

    assert response.status_code == 200, response.text
    assert response.json()[f"sent_{channel}"] is True
    assert b"Te esperamos" in recorder.requests[0].content


@pytest.mark.parametrize("channel,key,phone", [("whatsapp", "wa:56944444444", "56944444444"),
                                               ("instagram", "ig:777", "")])
def test_reply_without_credentials_says_so(client, auth, channel, key, phone):
    url = f"/api/admin/conversations/{_conversation(channel, key, phone)}/reply"
    response = client.post(url, headers=auth, json={"message": "Hola"})
    assert response.status_code == 502
    assert response.json()["detail"]


def test_instagram_send_limits_and_network_errors(monkeypatch):
    import asyncio

    from backend.services.instagram import send_instagram_text

    monkeypatch.setattr(settings, "INSTAGRAM_ACCESS_TOKEN", "valor-de-prueba")
    assert asyncio.run(send_instagram_text("1", "ñ" * 600))["sent"] is False

    _use_transport(monkeypatch, _Recorder(fail=True))
    assert asyncio.run(send_instagram_text("1", "hola"))["sent"] is False
