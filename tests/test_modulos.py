import json

import pytest

from backend.database import SessionLocal
from backend.models import SiteSettings
from backend.services import rubros

ADMIN = {
    "galerias": ["/api/admin/galleries", "/api/admin/drive-config"],
    "blog": ["/api/admin/blog-posts"],
    "agenda": ["/api/admin/appointments", "/api/admin/calendar/feeds"],
    "tablero": ["/api/board"],
}
PUBLIC = {
    "galerias": ["/api/galleries/cualquiera"],
    "blog": ["/api/blog", "/api/blog/cualquiera"],
    "agenda": ["/api/availability"],
    "portal": ["/api/client-portal/overview"],
}


def _usar(tmp_path, monkeypatch, **modules):
    datos = json.loads((rubros.RUBROS_DIR / "fotografia.json").read_text(encoding="utf-8"))
    datos = {**datos, "id": "prueba", "modules": {**datos["modules"], **modules}}
    (tmp_path / "prueba.json").write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1) or SiteSettings(id=1)
        cfg.rubro = "prueba"
        db.add(cfg)
        db.commit()


def _detalle(response):
    return response.json().get("detail") if response.status_code == 404 else None


@pytest.mark.parametrize("modulo", ["galerias", "blog", "agenda", "portal", "tablero"])
def test_modulo_apagado_no_responde(client, auth, tmp_path, monkeypatch, modulo):
    _usar(tmp_path, monkeypatch, **{modulo: False})

    for path in ADMIN.get(modulo, []):
        response = client.get(path, headers=auth)
        assert _detalle(response) == "Este módulo está apagado.", (path, response.status_code)
    for path in PUBLIC.get(modulo, []):
        assert _detalle(client.get(path)) == "Este módulo está apagado.", path
    assert client.get("/api/studio").json()["content"]["modules"][modulo] is False


def test_con_los_modulos_encendidos_todo_responde(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch)

    for paths in ADMIN.values():
        for path in paths:
            assert client.get(path, headers=auth).status_code == 200, path
    assert client.get("/api/blog").status_code == 200
    assert client.get("/api/availability").status_code == 200


def test_con_galerias_apagadas_la_portada_no_las_ofrece(client, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, galerias=False)

    assert client.get("/api/studio").json()["portfolio"] == []
