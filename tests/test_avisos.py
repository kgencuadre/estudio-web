"""Un mensaje o una reserva nueva avisan al dueño con la dirección de la pantalla correcta."""

from unittest.mock import patch

import pytest


@pytest.fixture
def sent():
    calls = []
    def fake(db, **kwargs):
        if kwargs["url"] != "/admin?tab=automations":  # los avisos de flujos van aparte
            calls.append(kwargs)
        return {"configured": False}

    with patch("backend.services.push_notifications.notify_admins", fake):
        yield calls


def test_an_incoming_message_opens_that_chat(client, sent):
    session = client.post("/api/chat/session").json()["session_id"]

    assert client.post("/api/chat", json={"session_id": session, "name": "Ana", "message": "Hola"}).status_code == 200

    [notice] = sent
    assert notice["url"].startswith("/admin?conversation=")
    assert "Ana" in notice["title"]


def test_a_web_booking_opens_the_requests_screen(client, sent):
    booking = {"name": "Ana", "phone": "+56900000001", "message": "Quiero fotos"}

    assert client.post("/api/bookings", json=booking).status_code == 200

    assert [notice["url"] for notice in sent] == ["/admin?tab=bookings"]


def test_the_owner_testing_the_ai_gets_no_notice(client, auth, sent):
    assert client.post("/api/admin/ai-test/message", json={"message": "Hola"}, headers=auth).status_code == 200

    assert sent == []


def test_a_broken_notice_does_not_lose_the_booking(client):
    with patch("backend.services.push_notifications.notify_admins", side_effect=RuntimeError("sin red")):
        result = client.post("/api/bookings", json={"name": "Ana", "phone": "+56900000001", "message": "x"})

    assert result.status_code == 200, result.text
