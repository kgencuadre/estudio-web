"""Pruebas del simulador local de Meta (P082): funciona sin internet."""
import asyncio

from backend.config import settings
from backend.services.whatsapp import send_whatsapp_text
from tests.fakes.meta import FakeMetaServer, build_instagram_webhook, build_whatsapp_webhook


def test_fake_meta_builds_signed_whatsapp_and_instagram_webhooks(client, monkeypatch):
    fake = FakeMetaServer(app_secret="secreto-sim-meta")
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "secreto-sim-meta")
    monkeypatch.setattr(settings, "WHATSAPP_VERIFY_TOKEN", "verify-sim")
    monkeypatch.setattr(settings, "INSTAGRAM_APP_SECRET", "secreto-sim-meta")
    monkeypatch.setattr(settings, "INSTAGRAM_ACCESS_TOKEN", "ig-token-sim")

    wa_payload = build_whatsapp_webhook(
        from_phone="56911112222",
        name="Camila Sim",
        messages=[{"id": "wamid.1", "type": "text", "text": {"body": "Hola desde Meta"}}],
    )
    res_wa = fake.send_webhook(client, "/api/whatsapp/webhook", wa_payload)
    assert res_wa.status_code == 200
    assert res_wa.json()["processed"] == 1

    ig_payload = build_instagram_webhook(
        sender_id="ig_user_1",
        events=[{"mid": "mid.1", "text": "Hola IG"}],
    )
    res_ig = fake.send_webhook(client, "/api/instagram/webhook", ig_payload)
    assert res_ig.status_code == 200
    assert res_ig.json()["processed"] == 1


def test_fake_meta_intercepts_outbound_whatsapp_and_can_simulate_failures(monkeypatch):
    fake = FakeMetaServer(app_secret="secreto-sim-meta")
    fake.install(monkeypatch)
    monkeypatch.setattr(settings, "WHATSAPP_ACCESS_TOKEN", "token-sim")
    monkeypatch.setattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "123456789")

    ok = asyncio.run(send_whatsapp_text("56933334444", "Hola desde el panel"))
    assert ok["sent"] is True
    assert len(fake.sent_messages) == 1
    assert fake.sent_messages[0]["to"] == "56933334444"
    assert fake.sent_messages[0]["text"]["body"] == "Hola desde el panel"

    fake.queue_error(status_code=429, code=130429, message="Rate limit hit")
    fail = asyncio.run(send_whatsapp_text("56933334444", "Segundo intento", max_retries=0))
    assert fail["sent"] is False
    assert fail["status_code"] == 429
