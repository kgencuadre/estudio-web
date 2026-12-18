"""Mensajero P021: POST /api/app/v1/login."""
import hashlib

from backend import models
from backend.database import SessionLocal
from backend.services.password import hash_password
from tests.contract.schema_check import load, problems

URL = "/api/app/v1/login"
OWNER = "audit-only-password"


def _entrar(client, username="", password=OWNER, device_name="Pixel de Ana"):
    return client.post(URL, json={"username": username, "password": password, "device_name": device_name})


def _crear_persona(nombre="Ana", clave="clave-de-ana-1"):
    with SessionLocal() as db:
        db.add(models.StaffUser(name=nombre, password_hash=hash_password(clave)))
        db.commit()


def test_el_dueno_entra_y_recibe_un_token(client):
    res = _entrar(client)
    assert res.status_code == 200
    datos = res.json()
    assert problems(datos, load("login")) == []
    assert datos["role"] == "owner"
    assert res.headers["cache-control"] == "no-store"
    assert len(datos["device_token"]) >= 43  # 32 bytes en base64 url


def test_solo_se_guarda_el_hash_del_token(client):
    datos = _entrar(client).json()
    with SessionLocal() as db:
        movil = db.get(models.AppDevice, datos["device_id"])
        assert movil.name == "Pixel de Ana"
        assert movil.staff_user_id is None
        assert movil.token_hash == hashlib.sha256(datos["device_token"].encode()).hexdigest()
        assert datos["device_token"] not in movil.token_hash


def test_una_persona_del_equipo_entra(client):
    _crear_persona()
    datos = _entrar(client, "ana", "clave-de-ana-1").json()
    assert datos["role"] == "staff"
    assert datos["user"] == "Ana"
    with SessionLocal() as db:
        assert db.get(models.AppDevice, datos["device_id"]).staff_user_id is not None


def test_dos_entradas_dan_tokens_distintos(client):
    assert _entrar(client).json()["device_token"] != _entrar(client).json()["device_token"]


def test_usuario_o_clave_malos_dan_el_mismo_error(client):
    _crear_persona()
    mala_clave = _entrar(client, "Ana", "otra")
    mal_usuario = _entrar(client, "nadie", "clave-de-ana-1")
    dueno_malo = _entrar(client, "", "otra")
    assert mala_clave.status_code == mal_usuario.status_code == dueno_malo.status_code == 401
    assert mala_clave.json() == mal_usuario.json() == dueno_malo.json()


def test_el_sexto_intento_se_bloquea(client):
    codigos = [_entrar(client, "", "mala").status_code for _ in range(6)]
    assert codigos[:5] == [401] * 5
    assert codigos[5] == 429


def test_un_nombre_de_500_letras_se_rechaza_diciendo_el_campo(client):
    res = _entrar(client, device_name="x" * 500)
    assert res.status_code == 422
    assert "device_name" in res.text


def test_nombre_vacio_se_rechaza(client):
    assert _entrar(client, device_name="   ").status_code == 422
