"""Ajustes muestra de cada conexión si está «conectado», si «falta» o qué error dio."""

from backend import updater
from backend.database import SessionLocal
from backend.services.mailer import get_or_create_email_config

IDS = {"password", "passkey", "email", "drive", "ai", "whatsapp", "instagram", "backup", "update"}


def read(client, auth):
    result = client.get("/api/admin/connections", headers=auth)
    assert result.status_code == 200, result.text
    return {item["id"]: item for item in result.json()}


def test_lists_every_connection_with_a_known_state(client, auth):
    items = read(client, auth)

    assert set(items) == IDS
    assert all(item["state"] in {"connected", "missing", "error"} for item in items.values())
    assert items["password"]["state"] == "connected"
    assert items["email"]["state"] == "missing"


def test_reports_the_last_error_of_a_connection(client, auth):
    with SessionLocal() as db:
        cfg = get_or_create_email_config(db)
        cfg.sender_email, cfg.app_password, cfg.last_error = "a@example.com", "x" * 16, "Google rechazó la clave"
        db.commit()

    email = read(client, auth)["email"]

    assert (email["state"], email["detail"]) == ("error", "Google rechazó la clave")


def test_backup_now_creates_a_copy_that_shows_as_connected(client, auth, monkeypatch, tmp_path):
    (tmp_path / "studio.db").write_bytes(b"")
    monkeypatch.setattr(updater, "ROOT", tmp_path)

    assert read(client, auth)["backup"]["state"] == "missing"
    assert client.post("/api/admin/system/backup", headers=auth).status_code == 200
    assert read(client, auth)["backup"]["state"] == "connected"


def test_requires_the_admin_token(client):
    assert client.get("/api/admin/connections").status_code in {401, 403}
