"""Pruebas P086: ventana de 24 horas y plantillas aprobadas de WhatsApp."""
from datetime import timedelta

from backend.config import settings
from backend.database import SessionLocal
from backend.models import Conversation, Message, utcnow
from tests.fakes.meta import FakeMetaServer


def test_24h_window_and_approved_templates(client, auth, monkeypatch):
    fake = FakeMetaServer().install(monkeypatch)
    monkeypatch.setattr(settings, "WHATSAPP_ACCESS_TOKEN", "tok-p086")
    monkeypatch.setattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "123456789")

    with SessionLocal() as db:
        conv_open = Conversation(channel="whatsapp", session_key="wa:56911110001", phone="56911110001")
        conv_closed = Conversation(channel="whatsapp", session_key="wa:56911110002", phone="56911110002")
        db.add_all([conv_open, conv_closed])
        db.flush()
        db.add(Message(conversation_id=conv_open.id, role="user", content="Hola", created_at=utcnow() - timedelta(hours=2)))
        db.add(Message(conversation_id=conv_closed.id, role="user", content="Hola ayer", created_at=utcnow() - timedelta(hours=26)))
        db.commit()
        open_id, closed_id = conv_open.id, conv_closed.id

    # En la bandeja se ve cuánto queda de la ventana
    convs = client.get("/api/admin/conversations", headers=auth).json()
    by_id = {c["id"]: c for c in convs}
    assert by_id[open_id]["window_open"] is True
    assert 20 * 3600 < by_id[open_id]["window_seconds_left"] <= 24 * 3600
    assert by_id[closed_id]["window_open"] is False
    assert by_id[closed_id]["window_seconds_left"] == 0

    # Fuera de ventana, enviar texto libre falla con mensaje claro
    res_free = client.post(
        f"/api/admin/conversations/{closed_id}/reply",
        headers=auth,
        json={"message": "Texto libre fuera de ventana"},
    )
    assert res_free.status_code == 400
    assert "plantilla" in res_free.json()["detail"].lower()

    # Crear plantilla (queda PENDING), intentar enviarla falla
    res_create = client.post(
        "/api/whatsapp/templates",
        headers=auth,
        json={"name": "promo_navidad", "category": "MARKETING", "body": "Hola {{1}}, promo {{2}}"},
    )
    assert res_create.status_code == 200
    pending_id = res_create.json()["id"]
    assert res_create.json()["status"] == "PENDING"

    res_send_pending = client.post(
        f"/api/whatsapp/conversations/{closed_id}/template",
        headers=auth,
        json={"template_id": pending_id, "params": ["Ana", "20%"]},
    )
    assert res_send_pending.status_code == 400

    # Sincronizar plantillas trae la aprobada del simulador ("recordatorio_cita") y sí se puede enviar
    res_sync = client.post("/api/whatsapp/templates/sync", headers=auth)
    assert res_sync.status_code == 200
    templates = client.get("/api/whatsapp/templates", headers=auth).json()
    approved = next(t for t in templates if t["status"] == "APPROVED")

    res_send_ok = client.post(
        f"/api/whatsapp/conversations/{closed_id}/template",
        headers=auth,
        json={"template_id": approved["id"], "params": ["Ana", "mañana 10:00"]},
    )
    assert res_send_ok.status_code == 200
    assert len(fake.sent_messages) == 1
    assert fake.sent_messages[0]["type"] == "template"
