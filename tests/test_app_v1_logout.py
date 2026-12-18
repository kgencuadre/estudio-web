"""Mensajero: cada móvil puede cerrar su propia sesión (también el de una persona del equipo)."""
import pytest

from backend import models
from backend.database import SessionLocal
from backend.services import app_pairing
from backend.services.password import hash_password

LOGOUT = "/api/app/v1/logout"
LISTA = "/api/admin/app/devices"


@pytest.fixture(autouse=True)
def _limpiar():
    app_pairing._live.clear()
    app_pairing._failures.clear()


def _entrar(client, nombre, username="", password="audit-only-password"):
    return client.post("/api/app/v1/login", json={"username": username, "password": password, "device_name": nombre}).json()


def _con(movil):
    return {"Authorization": f"Bearer {movil['device_token']}"}


def test_el_dueno_cierra_su_sesion_y_su_token_deja_de_valer(client, auth):
    movil = _entrar(client, "Pixel")
    res = client.post(LOGOUT, headers=_con(movil))
    assert res.status_code == 200 and res.json() == {"ok": True}
    assert client.get(LISTA, headers=auth).json() == []
    assert client.get("/api/app/v1/events/since?seq=0", headers=_con(movil)).status_code == 401


def test_una_persona_del_equipo_tambien_puede_salir(client, auth):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()
    movil = _entrar(client, "Móvil de Ana", "Ana", "clave-de-ana-1")
    assert client.post(LOGOUT, headers=_con(movil)).status_code == 200
    with SessionLocal() as db:
        assert db.get(models.AppDevice, movil["device_id"]).revoked_at is not None


def test_solo_revoca_el_movil_que_lo_pide(client, auth):
    uno, otro = _entrar(client, "Uno"), _entrar(client, "Otro")
    client.post(LOGOUT, headers=_con(uno))
    assert [d["name"] for d in client.get(LISTA, headers=auth).json()] == ["Otro"]


def test_sin_token_o_ya_revocado_da_401(client):
    assert client.post(LOGOUT).status_code == 401
    movil = _entrar(client, "Pixel")
    client.post(LOGOUT, headers=_con(movil))
    assert client.post(LOGOUT, headers=_con(movil)).status_code == 401
