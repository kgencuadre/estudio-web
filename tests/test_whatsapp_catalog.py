"""Pruebas P088: mensajes con botones, listas, ficha de catálogo y toque de botón en simulador."""
from backend.config import settings
from backend.database import SessionLocal
from backend.models import Conversation, Package
from tests.fakes.meta import FakeMetaServer, build_whatsapp_webhook


def test_interactive_buttons_lists_catalog_and_button_tap(client, auth, monkeypatch):
    fake = FakeMetaServer(app_secret="sec-p088").install(monkeypatch)
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "sec-p088")
    monkeypatch.setattr(settings, "WHATSAPP_ACCESS_TOKEN", "tok-p088")
    monkeypatch.setattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "123456789")

    with SessionLocal() as db:
        pkg = Package(name="Sesión Retrato", price="45000", description="10 fotos editadas", is_active=True)
        conv = Conversation(channel="whatsapp", session_key="wa:56944443333", phone="56944443333")
        db.add_all([pkg, conv])
        db.commit()
        pkg_id, conv_id = pkg.id, conv.id

    # Enviar mensaje con botones
    res_btn = client.post(
        f"/api/whatsapp/conversations/{conv_id}/buttons",
        headers=auth,
        json={"body": "¿Confirmas tu hora?", "buttons": [{"id": "si", "title": "Sí, confirmar"}, {"id": "no", "title": "Cambiar"}]},
    )
    assert res_btn.status_code == 200
    assert fake.sent_messages[-1]["type"] == "interactive"
    assert fake.sent_messages[-1]["interactive"]["type"] == "button"

    # Enviar mensaje con lista desplegable
    res_list = client.post(
        f"/api/whatsapp/conversations/{conv_id}/list",
        headers=auth,
        json={"body": "Elige un horario", "button_label": "Horarios", "rows": [{"id": "10", "title": "10:00 AM"}]},
    )
    assert res_list.status_code == 200
    assert fake.sent_messages[-1]["interactive"]["type"] == "list"

    # Enviar ficha de un servicio del catálogo con lista/botón
    res_cat = client.post(
        f"/api/whatsapp/conversations/{conv_id}/catalog/{pkg_id}",
        headers=auth,
    )
    assert res_cat.status_code == 200
    assert "Sesión Retrato" in fake.sent_messages[-1]["interactive"]["body"]["text"]

    # Simular que el cliente toca un botón en WhatsApp
    queued = []

    async def fake_dispatch(**kwargs):
        queued.append(kwargs)
        return True

    monkeypatch.setattr("backend.routers.whatsapp.buffer_and_dispatch_webhook", fake_dispatch)
    tap = build_whatsapp_webhook(
        from_phone="56944443333",
        name="Elena",
        messages=[
            {
                "id": "wamid.tap_1",
                "type": "interactive",
                "interactive": {"type": "button_reply", "button_reply": {"id": "si", "title": "Sí, confirmar"}},
            }
        ],
    )
    res_tap = fake.send_webhook(client, "/api/whatsapp/webhook", tap)
    assert res_tap.status_code == 200
    assert res_tap.json()["processed"] == 1
    assert queued[0]["user_message"] == "Sí, confirmar"
