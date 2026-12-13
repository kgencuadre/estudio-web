"""Correo e IA se pueden probar con lo escrito en pantalla, sin guardarlo."""

from unittest.mock import patch

from backend.services import agent

SAVED = {"sender_name": "Guardado", "sender_email": "guardado@example.com", "smtp_port": 587}
DRAFT = {"sender_name": "Borrador", "sender_email": "borrador@example.com", "smtp_port": 465, "app_password": "clavedeprueba123"}


def test_email_test_uses_the_draft_without_saving_it(client, auth):
    client.put("/api/admin/email-config", json={**SAVED, "app_password": "otraclavedeprueb"}, headers=auth)

    with patch("backend.services.mailer.smtplib.SMTP_SSL") as smtp:
        result = client.post("/api/admin/emails/test", json=DRAFT, headers=auth)

    assert result.status_code == 200, result.text
    server = smtp.return_value.__enter__.return_value
    server.login.assert_called_once_with("borrador@example.com", "clavedeprueba123")
    saved = client.get("/api/admin/email-config", headers=auth).json()
    assert (saved["sender_email"], saved["smtp_port"]) == ("guardado@example.com", 587)


def test_email_test_keeps_the_saved_password_when_none_is_typed(client, auth):
    client.put("/api/admin/email-config", json={**SAVED, "app_password": "otraclavedeprueb"}, headers=auth)

    with patch("backend.services.mailer.smtplib.SMTP") as smtp:
        result = client.post("/api/admin/emails/test", json={**SAVED, "app_password": ""}, headers=auth)

    assert result.status_code == 200, result.text
    smtp.return_value.__enter__.return_value.login.assert_called_once_with("guardado@example.com", "otraclavedeprueb")


def test_ai_test_uses_the_draft_instructions_without_saving_them(client, auth):
    seen = []

    def fake(db, cfg, instruction, history, **kwargs):
        seen.append(instruction)
        return "Respuesta de prueba"

    with patch.object(agent, "_generate_with_failover", fake):
        result = client.post(
            "/api/admin/ai-test/message",
            json={"message": "Hola", "draft": {"personality": "Habla como un marinero"}},
            headers=auth,
        )

    assert result.status_code == 200, result.text
    assert result.json() == {"reply": "Respuesta de prueba", "using_fallback": False}
    assert "Habla como un marinero" in seen[0]
    saved = client.get("/api/admin/ai-config", headers=auth).json()
    assert "marinero" not in saved["personality"]


def test_ai_test_message_needs_a_session(client):
    assert client.post("/api/admin/ai-test/message", json={"message": "Hola"}).status_code == 401
