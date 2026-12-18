"""Mensajero P023: lista y revoca móviles desde el panel (solo dueño)."""
import pytest

from backend import models
from backend.database import SessionLocal
from backend.services import app_pairing
from backend.services.password import hash_password
from tests.contract.schema_check import load, problems

URL = "/api/admin/app/devices"


@pytest.fixture(autouse=True)
def _limpiar():
    app_pairing._live.clear()
    app_pairing._failures.clear()


def _entrar(client, nombre, username="", password="audit-only-password"):
    return client.post("/api/app/v1/login", json={"username": username, "password": password, "device_name": nombre}).json()


def test_lista_vacia_al_principio(client, auth):
    assert client.get(URL, headers=auth).json() == []


def test_la_lista_cumple_el_contrato_y_dice_de_quien_es(client, auth):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()
    _entrar(client, "Pixel del dueño")
    _entrar(client, "Móvil de Ana", "Ana", "clave-de-ana-1")
    datos = client.get(URL, headers=auth).json()
    assert problems(datos, load("devices")) == []
    assert {d["name"]: d["person"] for d in datos} == {"Pixel del dueño": "Dueño", "Móvil de Ana": "Ana"}
    assert all(d["push_registered"] is False and d["last_seen_at"] is None for d in datos)
    assert "token" not in client.get(URL, headers=auth).text.lower()


def test_revocar_quita_el_movil_de_la_lista(client, auth):
    movil = _entrar(client, "Pixel")
    res = client.delete(f"{URL}/{movil['device_id']}", headers=auth)
    assert res.status_code == 200 and res.json() == {"ok": True}
    assert client.get(URL, headers=auth).json() == []
    with SessionLocal() as db:
        assert db.get(models.AppDevice, movil["device_id"]).revoked_at is not None


def test_revocar_dos_veces_o_uno_inexistente_da_404(client, auth):
    movil = _entrar(client, "Pixel")
    assert client.delete(f"{URL}/{movil['device_id']}", headers=auth).status_code == 200
    assert client.delete(f"{URL}/{movil['device_id']}", headers=auth).status_code == 404
    assert client.delete(f"{URL}/9999", headers=auth).status_code == 404


def test_el_equipo_no_ve_ni_revoca_moviles(client):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()
    token = client.post("/api/admin/login", json={"name": "Ana", "password": "clave-de-ana-1"}).json()["token"]
    cabecera = {"Authorization": f"Bearer {token}"}
    assert client.get(URL, headers=cabecera).status_code == 403
    assert client.delete(f"{URL}/1", headers=cabecera).status_code == 403
    assert client.get(URL).status_code == 401


def test_el_codigo_trae_el_qr_dibujado(client, auth):
    datos = client.post("/api/admin/app/pair", headers=auth).json()
    assert datos["qr_svg"].startswith("<svg")


def test_la_lista_solo_trae_las_claves_esperadas_y_marca_los_avisos(client, auth):
    movil = _entrar(client, "Pixel")
    with SessionLocal() as db:
        db.get(models.AppDevice, movil["device_id"]).push_endpoint = "https://push.ejemplo/secreto"
        db.commit()
    respuesta = client.get(URL, headers=auth)
    assert set(respuesta.json()[0]) == {"id", "name", "person", "created_at", "last_seen_at", "push_registered"}
    assert respuesta.json()[0]["push_registered"] is True
    assert "secreto" not in respuesta.text


def test_revocar_borra_el_endpoint_de_avisos(client, auth):
    movil = _entrar(client, "Pixel")
    with SessionLocal() as db:
        db.get(models.AppDevice, movil["device_id"]).push_endpoint = "https://push.ejemplo/x"
        db.commit()
    client.delete(f"{URL}/{movil['device_id']}", headers=auth)
    with SessionLocal() as db:
        assert db.get(models.AppDevice, movil["device_id"]).push_endpoint == ""


def test_el_equipo_no_puede_crear_codigos(client):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()
    token = client.post("/api/admin/login", json={"name": "Ana", "password": "clave-de-ana-1"}).json()["token"]
    assert client.post("/api/admin/app/pair", headers={"Authorization": f"Bearer {token}"}).status_code == 403
