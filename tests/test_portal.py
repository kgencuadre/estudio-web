"""Portal del cliente: cada quien ve solo lo suyo y puede recuperar su contraseña."""
import re
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.config import settings
from backend.database import SessionLocal
from backend.main import app
from backend.models import Appointment, Booking, Client, EmailConfig, EmailLog, Gallery
from backend.routers import client_portal
from backend.services import mailer, rate_limit

PASSWORD = "clave-inicial-123"
PUBLIC_URL = "https://fotos.example.test"


@pytest.fixture
def web():
    with TestClient(app) as client:
        token = client.post("/api/admin/login", json={"password": "audit-only-password"}).json()["token"]
        client.admin = {"Authorization": f"Bearer {token}"}
        yield client


@pytest.fixture
def mail(monkeypatch):
    """El correo está configurado y lo enviado queda en una lista: no sale nada."""
    sent = []
    monkeypatch.setattr(settings, "PUBLIC_URL", PUBLIC_URL)
    monkeypatch.setattr(client_portal, "send_email_smtp", lambda db, **data: sent.append(data))
    with SessionLocal() as db:
        config = mailer.get_or_create_email_config(db)
        config.sender_email, config.app_password = "estudio@example.test", "clave-de-mentira"
        db.commit()
    yield sent
    with SessionLocal() as db:
        config = db.get(EmailConfig, 1)
        config.sender_email, config.app_password = "", ""
        db.commit()


def make_client(web, name, total, paid):
    email = f"{name.lower()}@example.test"
    created = web.post("/api/admin/clients", headers=web.admin, json={"name": name, "email": email, "total_amount": total, "amount_paid": paid})
    assert created.status_code == 200, created.text
    client_id = created.json()["id"]
    assert web.put(f"/api/admin/clients/{client_id}/portal-account", headers=web.admin, json={"email": email, "password": PASSWORD}).status_code == 200
    with SessionLocal() as db:
        db.add_all([
            Appointment(client_id=client_id, title=f"Sesión de {name}", date="2030-05-02", time="11:00", notes="nota interna del estudio"),
            Appointment(client_id=client_id, title=f"Personal de {name}", date="2030-05-03", is_personal=True),
            Booking(client_id=client_id, name="Formulario público", message="dato de un desconocido"),
            Gallery(client_id=client_id, slug=f"galeria-{client_id}", title=f"Galería de {name}"),
            Gallery(client_id=client_id, slug=f"oculta-{client_id}", title=f"Oculta de {name}", is_public=False),
            Gallery(client_id=client_id, slug=f"vencida-{client_id}", title=f"Vencida de {name}", expires_at=datetime.now(timezone.utc) - timedelta(days=1)),
        ])
        db.commit()
    return client_id, email


def login(web, email, password=PASSWORD):
    rate_limit._BUCKETS.clear()
    return web.post("/api/client-portal/login", json={"email": email, "password": password})


def overview(web, token):
    return web.get("/api/client-portal/overview", headers={"Authorization": f"Bearer {token}"})


def test_each_client_sees_only_their_own_things(web):
    _, ana = make_client(web, "Ana", 100000, 30000)
    make_client(web, "Bruno", 200000, 200000)

    body = overview(web, login(web, ana).json()["token"])

    assert body.status_code == 200, body.text
    data = body.json()
    assert data["name"] == "Ana"
    assert [item["title"] for item in data["appointments"]] == ["Sesión de Ana"]
    assert [item["title"] for item in data["galleries"]] == ["Galería de Ana"]
    assert data["payment"] == {"total": 100000, "paid": 30000, "balance": 70000, "credit": 0}
    assert data["currency"]
    assert "Bruno" not in body.text
    assert "nota interna" not in body.text and "desconocido" not in body.text


def test_overview_needs_a_valid_session(web):
    _, ana = make_client(web, "Carla", 0, 0)
    token = login(web, ana).json()["token"]
    account, expires, signature = token.split(":")

    assert web.get("/api/client-portal/overview").status_code == 401
    assert overview(web, f"{int(account) + 1}:{expires}:{signature}").status_code == 401


def test_recovery_link_changes_the_password_once_and_closes_old_sessions(web, mail):
    _, email = make_client(web, "Dora", 0, 0)
    old_session = login(web, email).json()["token"]
    rate_limit._BUCKETS.clear()

    asked = web.post("/api/client-portal/recover", json={"email": f"  {email.upper()} "})

    assert asked.status_code == 200, asked.text
    assert [item["to_email"] for item in mail] == [email]
    token = re.search(rf"{PUBLIC_URL}/cliente#restablecer=(\S+)", mail[0]["body"]).group(1)

    changed = web.post("/api/client-portal/reset", json={"token": token, "password": "clave-nueva-456"})

    assert changed.status_code == 200, changed.text
    assert login(web, email, "clave-nueva-456").status_code == 200
    assert login(web, email).status_code == 401
    assert overview(web, old_session).status_code == 401
    rate_limit._BUCKETS.clear()
    assert web.post("/api/client-portal/reset", json={"token": token, "password": "otra-clave-789"}).status_code == 400


def test_recovery_answers_the_same_for_an_unknown_email(web, mail):
    _, email = make_client(web, "Elsa", 0, 0)
    rate_limit._BUCKETS.clear()
    known = web.post("/api/client-portal/recover", json={"email": email})
    unknown = web.post("/api/client-portal/recover", json={"email": "nadie@example.test"})

    assert known.json() == unknown.json()
    assert len(mail) == 1


@pytest.mark.parametrize("token", ["", "1:9999999999:firma", "no-es-un-enlace", "1:1:á"])
def test_reset_rejects_made_up_links(web, token):
    rate_limit._BUCKETS.clear()
    assert web.post("/api/client-portal/reset", json={"token": token, "password": "clave-nueva-456"}).status_code in (400, 422)


def test_reset_rejects_short_passwords(web):
    rate_limit._BUCKETS.clear()
    assert web.post("/api/client-portal/reset", json={"token": "1:1:x", "password": "corta"}).status_code == 422


def test_recovery_says_so_when_email_is_not_set_up(web, monkeypatch):
    monkeypatch.setattr(settings, "PUBLIC_URL", "")
    rate_limit._BUCKETS.clear()
    answer = web.post("/api/client-portal/recover", json={"email": "nadie@example.test"})

    assert answer.status_code == 503
    assert "estudio" in answer.json()["detail"]


def test_the_recovery_link_is_not_kept_in_the_email_history(web):
    with SessionLocal() as db:
        with pytest.raises(RuntimeError):
            mailer.send_email_smtp(db, to_email="ana@example.test", subject="Prueba", body="enlace-secreto", log_body="(enlace oculto)")
        assert db.query(EmailLog).order_by(EmailLog.id.desc()).first().body == "(enlace oculto)"
