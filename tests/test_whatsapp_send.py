"""Pruebas P084: envío de todos los tipos, leído, errores en español claro y reintentos."""
import asyncio

from backend.config import settings
from backend.services.whatsapp import mark_whatsapp_read, send_whatsapp_message, send_whatsapp_text
from tests.fakes.meta import FakeMetaServer


def test_whatsapp_send_all_types_and_mark_read(monkeypatch):
    fake = FakeMetaServer().install(monkeypatch)
    monkeypatch.setattr(settings, "WHATSAPP_ACCESS_TOKEN", "tok-p084")
    monkeypatch.setattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "123456789")

    assert asyncio.run(send_whatsapp_text("56911111111", "Hola"))["sent"] is True
    assert asyncio.run(send_whatsapp_message("56911111111", msg_type="image", media_url="https://ex.com/a.jpg", caption="Foto"))["sent"] is True
    assert asyncio.run(send_whatsapp_message("56911111111", msg_type="document", media_url="https://ex.com/a.pdf", filename="a.pdf"))["sent"] is True
    assert asyncio.run(send_whatsapp_message("56911111111", msg_type="audio", media_url="https://ex.com/a.ogg"))["sent"] is True
    assert asyncio.run(send_whatsapp_message("56911111111", msg_type="location", location={"latitude": -33.4, "longitude": -70.6, "name": "Estudio"}))["sent"] is True
    assert asyncio.run(send_whatsapp_message("56911111111", msg_type="reaction", reaction={"message_id": "wamid.1", "emoji": "👍"}))["sent"] is True
    assert asyncio.run(mark_whatsapp_read("wamid.1"))["sent"] is True

    assert len(fake.sent_messages) == 6
    assert len(fake.read_receipts) == 1


def test_whatsapp_retries_temporary_failure_and_explains_permanent_failure(monkeypatch):
    fake = FakeMetaServer().install(monkeypatch)
    monkeypatch.setattr(settings, "WHATSAPP_ACCESS_TOKEN", "tok-p084")
    monkeypatch.setattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "123456789")

    # Fallo temporal (429) seguido de éxito en el reintento
    fake.queue_error(status_code=429, code=130429, message="Rate limit")
    res_retry = asyncio.run(send_whatsapp_text("56911111111", "Reintento", retry_delay=0.0))
    assert res_retry["sent"] is True
    assert res_retry["attempts"] == 2

    # Fallo definitivo (fuera de ventana 24h, código 131047) -> no reintenta y explica en español
    fake.queue_error(status_code=400, code=131047, message="Re-engagement message")
    res_perm = asyncio.run(send_whatsapp_text("56911111111", "Tarde", retry_delay=0.0))
    assert res_perm["sent"] is False
    assert res_perm["permanent"] is True
    assert res_perm["attempts"] == 1
    assert "24 horas" in res_perm["reason"]
