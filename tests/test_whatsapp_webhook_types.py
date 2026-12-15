"""Pruebas P083: recibir todos los tipos de mensajes, reacciones, estados y evitar duplicados."""
from backend.config import settings
from backend.database import SessionLocal
from backend.models import Conversation, Message
from tests.fakes.meta import FakeMetaServer, build_whatsapp_webhook


def _setup_meta(monkeypatch):
    fake = FakeMetaServer(app_secret="sec-p083")
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "sec-p083")
    return fake


def test_whatsapp_webhook_rejects_missing_or_bad_signature(client, monkeypatch):
    _setup_meta(monkeypatch)
    payload = build_whatsapp_webhook(messages=[{"id": "w1", "type": "text", "text": {"body": "Hola"}}])
    res = client.post("/api/whatsapp/webhook", json=payload)
    assert res.status_code == 403


def test_whatsapp_webhook_receives_all_message_types_and_deduplicates(client, monkeypatch):
    fake = _setup_meta(monkeypatch)
    queued = []

    async def fake_dispatch(**kwargs):
        queued.append(kwargs)
        return True

    monkeypatch.setattr("backend.routers.whatsapp.buffer_and_dispatch_webhook", fake_dispatch)

    messages = [
        {"id": "m_text", "type": "text", "text": {"body": "Hola estudio"}},
        {"id": "m_img", "type": "image", "image": {"id": "media_1", "caption": "Esta pose"}},
        {"id": "m_vid", "type": "video", "video": {"id": "media_2", "caption": "Video ref"}},
        {"id": "m_aud", "type": "audio", "audio": {"id": "media_3"}},
        {"id": "m_doc", "type": "document", "document": {"id": "media_4", "filename": "contrato.pdf"}},
        {
            "id": "m_loc",
            "type": "location",
            "location": {"latitude": -33.4489, "longitude": -70.6693, "name": "Plaza de Armas", "address": "Santiago"},
        },
        {
            "id": "m_cnt",
            "type": "contacts",
            "contacts": [{"name": {"formatted_name": "Juan Pérez"}, "phones": [{"phone": "+56988887777"}]}],
        },
        {"id": "m_btn", "type": "button", "button": {"text": "Confirmar hora", "payload": "confirm_1"}},
        {
            "id": "m_int_btn",
            "type": "interactive",
            "interactive": {"type": "button_reply", "button_reply": {"id": "btn_si", "title": "Sí, agendar"}},
        },
        {
            "id": "m_int_list",
            "type": "interactive",
            "interactive": {"type": "list_reply", "list_reply": {"id": "pkg_gold", "title": "Paquete Gold"}},
        },
    ]
    payload = build_whatsapp_webhook(from_phone="56912345678", name="Sofía", messages=messages)
    res = fake.send_webhook(client, "/api/whatsapp/webhook", payload)
    assert res.status_code == 200
    assert res.json()["processed"] == 10
    assert len(queued) == 10

    by_id = {m["external_id"]: m for m in queued}
    assert "Esta pose" in by_id["m_img"]["user_message"]
    assert "video" in by_id["m_vid"]["user_message"].lower()
    assert "contrato.pdf" in by_id["m_doc"]["user_message"]
    assert "Plaza de Armas" in by_id["m_loc"]["user_message"]
    assert "Juan Pérez" in by_id["m_cnt"]["user_message"]
    assert by_id["m_btn"]["user_message"] == "Confirmar hora"
    assert by_id["m_int_btn"]["user_message"] == "Sí, agendar"
    assert by_id["m_int_list"]["user_message"] == "Paquete Gold"


def test_whatsapp_webhook_dedup_persisted_and_reactions_and_statuses(client, monkeypatch):
    fake = _setup_meta(monkeypatch)
    with SessionLocal() as db:
        conv = Conversation(channel="whatsapp", session_key="wa:56955556666", phone="56955556666")
        db.add(conv)
        db.flush()
        msg_out = Message(
            conversation_id=conv.id,
            role="assistant",
            content="Tu cita quedó lista",
            external_id="wamid.out_99",
            status="enviando",
        )
        msg_in = Message(
            conversation_id=conv.id,
            role="user",
            content="Hola",
            external_id="wamid.in_dup",
        )
        db.add_all([msg_out, msg_in])
        db.commit()

    # Reenviar un mensaje ya guardado no se procesa de nuevo
    dup_payload = build_whatsapp_webhook(
        from_phone="56955556666",
        name="Luis",
        messages=[{"id": "wamid.in_dup", "type": "text", "text": {"body": "Hola"}}],
    )
    res_dup = fake.send_webhook(client, "/api/whatsapp/webhook", dup_payload)
    assert res_dup.status_code == 200
    assert res_dup.json()["processed"] == 0

    # Reacción sobre un mensaje existente
    react_payload = build_whatsapp_webhook(
        from_phone="56955556666",
        name="Luis",
        messages=[
            {
                "id": "wamid.react_1",
                "type": "reaction",
                "reaction": {"message_id": "wamid.out_99", "emoji": "❤️"},
            }
        ],
    )
    res_react = fake.send_webhook(client, "/api/whatsapp/webhook", react_payload)
    assert res_react.status_code == 200

    # Estados: sent -> delivered -> read
    for st in ("sent", "delivered", "read"):
        st_payload = build_whatsapp_webhook(
            statuses=[{"id": "wamid.out_99", "status": st, "recipient_id": "56955556666", "timestamp": "1734200200"}]
        )
        assert fake.send_webhook(client, "/api/whatsapp/webhook", st_payload).status_code == 200

    with SessionLocal() as db:
        refreshed = db.query(Message).filter(Message.external_id == "wamid.out_99").first()
        assert refreshed.status == "leído"
        assert refreshed.meta.get("reaction") == "❤️"
