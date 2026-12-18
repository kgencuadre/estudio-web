"""Mensajero P024: los tokens de móvil abren las rutas del panel según su dueño."""
from datetime import datetime, timedelta, timezone

import pytest

from backend import models
from backend.database import SessionLocal
from backend.services import app_devices
from backend.services.password import hash_password

COBROS = "/api/admin/clients/1/payments"
BANDEJA = "/api/admin/conversations"


def _cab(token):
    return {"Authorization": f"Bearer {token}"}


def _movil(client, username="", password="audit-only-password"):
    return client.post(
        "/api/app/v1/login", json={"username": username, "password": password, "device_name": "Pixel"}
    ).json()


@pytest.fixture
def ana(client):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()


def test_el_movil_del_dueno_entra_a_todo(client):
    token = _movil(client)["device_token"]
    assert client.get(BANDEJA, headers=_cab(token)).status_code == 200
    assert client.get(COBROS, headers=_cab(token)).status_code != 403
    assert client.get("/api/admin/app/devices", headers=_cab(token)).status_code == 200


def test_el_movil_del_equipo_solo_entra_a_la_bandeja(client, ana):
    token = _movil(client, "Ana", "clave-de-ana-1")["device_token"]
    assert client.get(BANDEJA, headers=_cab(token)).status_code == 200
    assert client.get(COBROS, headers=_cab(token)).status_code == 403
    assert client.get("/api/admin/app/devices", headers=_cab(token)).status_code == 403


def test_movil_revocado_da_401_en_el_acto(client, auth):
    movil = _movil(client)
    assert client.get(BANDEJA, headers=_cab(movil["device_token"])).status_code == 200
    client.delete(f"/api/admin/app/devices/{movil['device_id']}", headers=auth)
    assert client.get(BANDEJA, headers=_cab(movil["device_token"])).status_code == 401


def test_token_inventado_da_401(client):
    assert client.get(BANDEJA, headers=_cab("no-existe")).status_code == 401


def test_si_se_borra_a_la_persona_su_movil_deja_de_valer(client, ana):
    token = _movil(client, "Ana", "clave-de-ana-1")["device_token"]
    with SessionLocal() as db:
        db.query(models.AppDevice).delete()
        db.query(models.StaffUser).delete()
        db.commit()
    assert client.get(BANDEJA, headers=_cab(token)).status_code == 401


def test_el_token_del_panel_sigue_igual(client, auth):
    assert client.get(BANDEJA, headers=auth).status_code == 200


def _visto(device_id):
    with SessionLocal() as db:
        return db.get(models.AppDevice, device_id).last_seen_at


def test_ultima_vez_visto_se_anota_y_como_mucho_una_vez_por_minuto(client, monkeypatch):
    movil = _movil(client)
    cab = _cab(movil["device_token"])
    assert _visto(movil["device_id"]) is None
    client.get(BANDEJA, headers=cab)
    primera = _visto(movil["device_id"])
    assert primera is not None
    client.get(BANDEJA, headers=cab)
    assert _visto(movil["device_id"]) == primera
    with SessionLocal() as db:
        device = db.get(models.AppDevice, movil["device_id"])
        device.last_seen_at = datetime.now(timezone.utc) - timedelta(seconds=61)
        db.commit()
    client.get(BANDEJA, headers=cab)
    assert _visto(movil["device_id"]) > datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=30)


def test_el_hash_del_token_no_sirve_como_token(client):
    movil = _movil(client)
    assert client.get(BANDEJA, headers=_cab(app_devices.hash_token(movil["device_token"]))).status_code == 401
