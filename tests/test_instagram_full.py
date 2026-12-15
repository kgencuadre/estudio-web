"""Pruebas P090: Instagram a la par (reacciones, leído, entrega, quick_reply y ventana 24h)."""
from datetime import timedelta

from backend.config import settings
from backend.database import SessionLocal
from backend.models import Conversation, Message, utcnow
from tests.fakes.meta import FakeMetaServer, build_instagram_webhook


def test_instagram_reactions_delivery_read_and_quick_reply(client, monkeypatch):
    fake = FakeMetaServer(app_secret="sec-ig-p090").install(monkeypatch)
    monkeypatch.setattr(settings, "INSTAGRAM_APP_SECRET", "sec-ig-p090")
    monkeypatch.setattr(settings, "INSTAGRAM_ACCESS_TOKEN", "tok-ig-p090")

    with SessionLocal() as db:
        conv = Conversation(channel="instagram", session_key="ig:ig_900", phone="")
        db.add(conv)
        db.flush()
        msg = Message(conversation_id=conv.id, role="assistant", content="Hola IG", external_id="mid.out_1", status="enviado")
        db.add(msg)
        db.commit()

    # Reacción + delivery + read
    payload = build_instagram_webhook(
        sender_id="ig_900",
        events=[
            {"reaction": {"mid": "mid.out_1", "action": "react", "emoji": "🔥"}},
            {"delivery": {"mids": ["mid.out_1"], "watermark": 1734200000000}},
            {"read": {"mid": "mid.out_1", "watermark": 1734200000000}},
        ],
    )
    res = fake.send_webhook(client, "/api/instagram/webhook", payload)
    assert res.status_code == 200
    assert res.json()["processed"] == 3

    with SessionLocal() as db:
        refreshed = db.query(Message).filter(Message.external_id == "mid.out_1").first()
        assert refreshed.status == "leído"
        assert refreshed.meta.get("reaction") == "🔥"

    # Quick reply / postback
    queued = []

    async def fake_dispatch(**kwargs):
        queued.append(kwargs)
        return True

    monkeypatch.setattr("backend.routers.instagram.buffer_and_dispatch_webhook", fake_dispatch)
    qr_payload = build_instagram_webhook(
        sender_id="ig_900",
        events=[{"mid": "mid.qr_1", "text": "Quiero reservar", "quick_reply": {"payload": "book_now"}}],
    )
    assert fake.send_webhook(client, "/api/instagram/webhook", qr_payload).json()["processed"] == 1
    assert queued[0]["user_message"] == "Quiero reservar"

    pb_payload = build_instagram_webhook(
        sender_id="ig_900",
        events=[{"postback": {"mid": "mid.pb_1", "title": "Ver precios", "payload": "prices"}}],
    )
    assert fake.send_webhook(client, "/api/instagram/webhook", pb_payload).json()["processed"] == 1
    assert queued[1]["user_message"] == "Ver precios"


def test_instagram_24h_window_blocks_late_reply(client, auth, monkeypatch):
    FakeMetaServer().install(monkeypatch)
    monkeypatch.setattr(settings, "INSTAGRAM_ACCESS_TOKEN", "tok-ig-p090")

    with SessionLocal() as db:
        conv = Conversation(channel="instagram", session_key="ig:999001", phone="")
        db.add(conv)
        db.flush()
        db.add(Message(conversation_id=conv.id, role="user", content="Hola ayer", created_at=utcnow() - timedelta(hours=26)))
        db.commit()
        conv_id = conv.id

    res = client.post(
        f"/api/admin/conversations/{conv_id}/reply",
        headers=auth,
        json={"message": "Tarde en IG"},
    )
    assert res.status_code == 400
    assert "24 horas" in res.json()["detail"]
