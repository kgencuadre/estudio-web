"""Pruebas P085: sincronizar mensajes del celular, historial y contactos sin activar la IA."""
from backend.config import settings
from backend.database import SessionLocal
from backend.models import Client, Conversation, Message
from tests.fakes.meta import (
    FakeMetaServer,
    build_whatsapp_echo_webhook,
    build_whatsapp_history_webhook,
    build_whatsapp_state_sync_webhook,
)


def test_phone_echo_appears_in_inbox_and_pauses_ai(client, monkeypatch):
    fake = FakeMetaServer(app_secret="sec-p085")
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "sec-p085")

    called = []
    monkeypatch.setattr("backend.routers.whatsapp.buffer_and_dispatch_webhook", lambda **kw: called.append(kw))

    payload = build_whatsapp_echo_webhook(to_phone="56977778888", text="Hola, te escribo desde mi celular", msg_id="wamid.echo_1")
    res = fake.send_webhook(client, "/api/whatsapp/webhook", payload)
    assert res.status_code == 200
    assert res.json()["processed"] == 1
    assert called == []  # La IA NO responde a lo escrito desde el celular

    # Reenviar el mismo eco no duplica
    res2 = fake.send_webhook(client, "/api/whatsapp/webhook", payload)
    assert res2.json()["processed"] == 0

    with SessionLocal() as db:
        conv = db.query(Conversation).filter(Conversation.session_key == "wa:56977778888").first()
        assert conv is not None
        assert conv.ai_resume_at is not None  # IA pausada porque escribió una persona desde el celular
        msgs = db.query(Message).filter(Message.conversation_id == conv.id).all()
        assert len(msgs) == 1
        assert msgs[0].sender == "celular"
        assert msgs[0].content == "Hola, te escribo desde mi celular"


def test_history_and_contact_sync_import_without_ai(client, monkeypatch):
    fake = FakeMetaServer(app_secret="sec-p085")
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "sec-p085")

    sync_payload = build_whatsapp_state_sync_webhook(
        contacts=[{"full_name": "María Celular", "first_name": "María", "phone_number": "56966665555"}]
    )
    assert fake.send_webhook(client, "/api/whatsapp/webhook", sync_payload).json()["processed"] == 1

    history_payload = build_whatsapp_history_webhook(
        threads=[
            {
                "id": "56966665555",
                "messages": [
                    {"id": "wamid.hist_1", "from": "56966665555", "type": "text", "text": {"body": "Consulta antigua"}},
                    {"id": "wamid.hist_2", "from": "56900000000", "to": "56966665555", "type": "text", "text": {"body": "Respuesta antigua"}},
                ],
            }
        ]
    )
    assert fake.send_webhook(client, "/api/whatsapp/webhook", history_payload).json()["processed"] == 2

    with SessionLocal() as db:
        cli = db.query(Client).filter(Client.phone == "56966665555").first()
        assert cli is not None and cli.name == "María Celular"
        conv = db.query(Conversation).filter(Conversation.session_key == "wa:56966665555").first()
        assert conv is not None
        msgs = db.query(Message).filter(Message.conversation_id == conv.id).order_by(Message.id).all()
        assert [m.external_id for m in msgs] == ["wamid.hist_1", "wamid.hist_2"]
        assert msgs[0].role == "user"
        assert msgs[1].role == "assistant" and msgs[1].sender == "celular"
