"""Pruebas P087: difusiones por etiqueta, costo estimado, programación y baja con una palabra."""
import json

from backend.config import settings
from backend.database import SessionLocal
from backend.models import Client, Conversation, WhatsAppTemplate
from tests.fakes.meta import FakeMetaServer, build_whatsapp_webhook


def test_broadcast_respects_labels_and_opt_out_keyword(client, auth, monkeypatch):
    fake = FakeMetaServer(app_secret="sec-p087").install(monkeypatch)
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "sec-p087")
    monkeypatch.setattr(settings, "WHATSAPP_ACCESS_TOKEN", "tok-p087")
    monkeypatch.setattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "123456789")

    with SessionLocal() as db:
        tpl = WhatsAppTemplate(name="promo_vip", category="MARKETING", language="es", body="Hola {{1}}, 20% off", status="APPROVED")
        k1 = Client(name="Uno", phone="56910000001", marketing_opt_in=True)
        k2 = Client(name="Dos", phone="56910000002", marketing_opt_in=True)
        db.add_all([k1, k2])
        db.flush()
        c1 = Conversation(channel="whatsapp", session_key="wa:56910000001", phone="56910000001", labels_json=json.dumps(["VIP"]), client_id=k1.id)
        c2 = Conversation(channel="whatsapp", session_key="wa:56910000002", phone="56910000002", labels_json=json.dumps(["VIP"]), client_id=k2.id)
        c3 = Conversation(channel="whatsapp", session_key="wa:56910000003", phone="56910000003", labels_json=json.dumps(["Otros"]))
        db.add_all([tpl, c1, c2, c3])
        db.commit()
        tpl_id = tpl.id

    # El cliente 2 responde "BAJA" por webhook -> queda dado de baja
    opt_out_payload = build_whatsapp_webhook(
        from_phone="56910000002",
        name="Cliente Dos",
        messages=[{"id": "wamid.baja_1", "type": "text", "text": {"body": "BAJA"}}],
    )
    assert fake.send_webhook(client, "/api/whatsapp/webhook", opt_out_payload).status_code == 200

    # Previsualizar audiencia VIP: solo 1 elegible (c1), 1 dado de baja (c2), c3 no tiene etiqueta
    prev = client.post("/api/whatsapp/broadcasts/preview", headers=auth, json={"label": "VIP", "template_id": tpl_id}).json()
    assert prev["eligible_count"] == 1
    assert prev["skipped_opt_out"] == 1
    assert prev["estimated_cost_usd"] > 0

    # Crear y enviar difusión
    created = client.post(
        "/api/whatsapp/broadcasts",
        headers=auth,
        json={"name": "Promo VIP", "label_filter": "VIP", "template_id": tpl_id, "params": ["Cliente"]},
    ).json()
    sent = client.post(f"/api/whatsapp/broadcasts/{created['id']}/send", headers=auth).json()
    assert sent["sent_count"] == 1
    assert sent["skipped_opt_out"] == 1
    assert len(fake.sent_messages) == 1
    assert fake.sent_messages[0]["to"] == "56910000001"

    # Reenviar la misma campaña devuelve 409 (idempotencia)
    dup_send = client.post(f"/api/whatsapp/broadcasts/{created['id']}/send", headers=auth)
    assert dup_send.status_code == 409
