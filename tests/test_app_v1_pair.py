"""Mensajero P022: emparejar el móvil con un código de 6 cifras."""
from urllib.parse import parse_qs, urlparse

from backend import models
from backend.database import SessionLocal
from backend.services import app_pairing
from backend.services.password import hash_password
from tests.contract.schema_check import load, problems

import pytest


@pytest.fixture(autouse=True)
def _limpiar_codigos():
    app_pairing._live.clear()
    app_pairing._failures.clear()
    yield
    app_pairing._live.clear()
    app_pairing._failures.clear()


CREAR = "/api/admin/app/pair"
CANJEAR = "/api/app/v1/pair"


def _crear(client, auth):
    res = client.post(CREAR, headers=auth)
    assert res.status_code == 200, res.text
    return res.json()


def _canjear(client, code, name="Pixel"):
    return client.post(CANJEAR, json={"code": code, "device_name": name})


def test_crear_da_codigo_de_6_cifras_y_enlace(client, auth):
    datos = _crear(client, auth)
    assert problems(datos, load("pair_create")) == []
    assert len(datos["code"]) == 6 and datos["code"].isdigit()
    enlace = urlparse(datos["qr"])
    assert enlace.scheme == "mensajero" and enlace.netloc == "emparejar"
    consulta = parse_qs(enlace.query)
    assert consulta["c"] == [datos["code"]]
    assert consulta["u"][0].startswith("http")


def test_canje_bueno_da_token_de_dispositivo(client, auth):
    codigo = _crear(client, auth)["code"]
    res = _canjear(client, codigo)
    assert res.status_code == 200
    datos = res.json()
    assert problems(datos, load("login")) == []
    assert datos["role"] == "owner"
    with SessionLocal() as db:
        assert db.get(models.AppDevice, datos["device_id"]).name == "Pixel"


def test_un_codigo_sirve_una_sola_vez(client, auth):
    codigo = _crear(client, auth)["code"]
    assert _canjear(client, codigo).status_code == 200
    assert _canjear(client, codigo).status_code == 401


def test_un_codigo_vencido_no_sirve(client, auth, monkeypatch):
    codigo = _crear(client, auth)["code"]
    ahora = app_pairing._now()
    monkeypatch.setattr(app_pairing, "_now", lambda: ahora + 601)
    assert _canjear(client, codigo).status_code == 401


def test_un_codigo_equivocado_da_401_y_diez_intentos_bloquean(client, auth):
    _crear(client, auth)
    codigos = [_canjear(client, "000000").status_code for _ in range(11)]
    assert codigos[:10] == [401] * 10
    assert codigos[10] == 429


def test_tope_global_de_fallos_aunque_cambie_la_ip(client, auth, monkeypatch):
    codigo = _crear(client, auth)["code"]
    monkeypatch.setattr(app_pairing, "MAX_FAILURES", 3)
    for _ in range(3):
        app_pairing.redeem_code("000000")
    assert _canjear(client, codigo).status_code == 429  # ni el código bueno entra hasta que pase la ventana


def test_maximo_tres_codigos_vivos(client, auth):
    codigos = [_crear(client, auth)["code"] for _ in range(4)]
    assert _canjear(client, codigos[0]).status_code == 401  # el más viejo se descarta
    for vivo in codigos[1:]:
        assert _canjear(client, vivo).status_code == 200


def test_el_equipo_no_puede_crear_codigos(client):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()
    token = client.post("/api/admin/login", json={"name": "Ana", "password": "clave-de-ana-1"}).json()["token"]
    assert client.post(CREAR, headers={"Authorization": f"Bearer {token}"}).status_code == 403
    assert client.post(CREAR).status_code == 401
