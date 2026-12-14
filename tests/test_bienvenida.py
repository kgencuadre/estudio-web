"""P058: el asistente de primera vez elige rubro y deja el negocio listo, sin borrar nada del dueño."""
import json
import re

import pytest

from backend.config import settings
from backend.database import Base, SessionLocal, engine
from backend.models import Client, Package

DATOS = {
    "rubro": "salon", "studio_name": "Salón Luna", "contact_phone": "+56 9 1111 1111",
    "contact_email": "hola@ejemplo.cl", "address": "Calle 1",
    "booking_times": "09:00, 10:00", "booking_weekdays": "1,2,3",
    "service": {"name": "Peinado de fiesta", "price": 25000},
}


@pytest.fixture
def nuevo(monkeypatch):
    from fastapi.testclient import TestClient

    from backend.main import app
    from backend.services import rate_limit

    monkeypatch.setattr(settings, "RUBRO", "")
    monkeypatch.setattr(settings, "STUDIO_NAME", "Mi negocio")
    Base.metadata.drop_all(bind=engine)
    rate_limit._BUCKETS.clear()
    with TestClient(app) as client:
        token = client.post("/api/admin/login", json={"password": "audit-only-password"}).json()["token"]
        yield client, {"Authorization": f"Bearer {token}"}


def _nombres(client, auth):
    return {p["name"]: p["is_active"] for p in client.get("/api/admin/packages", headers=auth).json()}


def test_una_instalacion_vacia_tiene_el_asistente_pendiente(nuevo):
    client, auth = nuevo
    estado = client.get("/api/admin/setup", headers=auth).json()
    assert estado["pending"] is True
    assert estado["rubro"] == "fotografia"
    assert {r["id"] for r in estado["rubros"]} >= {"fotografia", "salon", "tienda"}
    assert estado["rubros"][0].keys() >= {"id", "name", "modules", "words"}


def test_completar_deja_el_negocio_listo(nuevo):
    from backend.services import rubros

    client, auth = nuevo
    # Lo que el panel crea antes de elegir rubro no puede quedarse con textos de otro.
    for ruta in ("ai-config", "message-content-settings", "automations"):
        assert client.get(f"/api/admin/{ruta}", headers=auth).status_code == 200
    respuesta = client.put("/api/admin/setup", json=DATOS, headers=auth)
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["pending"] is False
    assert _nombres(client, auth) == {"Peinado de fiesta": True}
    contenido = client.get("/api/studio").json()["content"]
    assert contenido["studio_name"] == "Salón Luna"
    assert contenido["hero_title"] == rubros.load("salon").texts["hero_title"]
    assert contenido["address"] == "Calle 1"
    guardado = client.get("/api/admin/site-settings", headers=auth).json()
    assert (guardado["booking_times"], guardado["booking_weekdays"]) == ("09:00, 10:00", "1,2,3")
    ia = client.get("/api/admin/ai-config", headers=auth).json()
    textos = json.dumps(
        [ia, client.get("/api/admin/message-content-settings", headers=auth).json(),
         client.get("/api/admin/automations", headers=auth).json()], ensure_ascii=False,
    ).lower()
    halladas = [textos[max(0, m.start() - 80):m.end() + 40] for m in re.finditer("fotograf|galería|create_gallery|portafolio", textos)]
    assert not halladas


def test_sin_primer_servicio_quedan_los_ejemplos_del_rubro(nuevo):
    from backend.services import rubros

    client, auth = nuevo
    assert client.put("/api/admin/setup", json={**DATOS, "service": None}, headers=auth).status_code == 200
    assert sorted(_nombres(client, auth)) == sorted(s.name for s in rubros.load("salon").services)


def test_repetir_no_borra_nada(nuevo):
    client, auth = nuevo
    with SessionLocal() as db:
        db.add(Client(name="Ana", phone="+56900000001"))
        db.add(Package(name="Mío", price=10, description="", deliverables=""))
        db.commit()
    assert client.get("/api/admin/setup", headers=auth).json()["pending"] is False
    antes = set(_nombres(client, auth))
    ia = client.get("/api/admin/ai-config", headers=auth).json()
    assert client.put("/api/admin/ai-config", json={"identity": "Texto del dueño"}, headers=auth).status_code == 200, ia
    assert client.put("/api/admin/setup", json=DATOS, headers=auth).status_code == 200
    despues = _nombres(client, auth)
    assert antes <= set(despues)
    assert despues["Mío"] is True and despues["Peinado de fiesta"] is True
    assert [despues[n] for n in antes - {"Mío"}] == [False] * (len(antes) - 1)  # ejemplos apagados
    assert client.get("/api/admin/ai-config", headers=auth).json()["identity"] == "Texto del dueño"
    with SessionLocal() as db:
        assert db.query(Client).count() == 1


def test_datos_invalidos(nuevo):
    client, auth = nuevo
    for cambio in ({"rubro": "no_existe"}, {"studio_name": "  "}, {"booking_times": "tarde"}, {"service": {"name": "X", "price": -1}}):
        assert client.put("/api/admin/setup", json={**DATOS, **cambio}, headers=auth).status_code == 422, cambio
    assert client.get("/api/admin/setup", headers=auth).json()["pending"] is True
    assert client.get("/api/admin/setup").status_code == 401


def test_dos_peticiones_a_la_vez_no_chocan_al_crear_la_ia(nuevo, monkeypatch):
    from backend.models import AIConfig
    from backend.services import agent

    originales = agent.default_sections

    def otra_se_adelanta():
        with SessionLocal() as otra:
            otra.add(AIConfig(id=1, **originales()))
            otra.commit()
        return originales()

    with SessionLocal() as db:
        db.query(AIConfig).delete()
        db.commit()
        monkeypatch.setattr(agent, "default_sections", otra_se_adelanta)
        assert agent.get_or_create_ai_config(db).id == 1
