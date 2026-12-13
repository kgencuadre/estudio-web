"""Perfil del negocio: un solo lugar, y todo lo que usa esos datos lee de él."""
import re
from io import BytesIO
from pathlib import Path

from PIL import Image

from backend.database import SessionLocal
from backend.services import business

BACKEND = Path(__file__).resolve().parent.parent / "backend"

PERFIL = {
    "studio_name": "Negocio Cambiado", "currency": "S/", "timezone": "America/Lima",
    "country": "pe", "address": "Calle Falsa 123", "rubro": "fotografia",
}


def _guardar(client, auth, **cambios):
    respuesta = client.put("/api/admin/site-settings", json=cambios, headers=auth)
    assert respuesta.status_code == 200, respuesta.text


def test_perfil_reune_los_datos_guardados(client, auth):
    _guardar(client, auth, **PERFIL)

    with SessionLocal() as db:
        perfil = business.profile(db)

    assert (perfil.name, perfil.currency, perfil.timezone) == ("Negocio Cambiado", "S/", "America/Lima")
    assert (perfil.country, perfil.address, perfil.rubro) == ("PE", "Calle Falsa 123", "fotografia")


def test_web_calendario_manifiesto_y_respuestas_leen_del_perfil(client, auth, monkeypatch):
    from backend.config import settings

    monkeypatch.setattr(settings, "CALENDAR_ICS_TOKEN", "ficha")
    _guardar(client, auth, **PERFIL)

    estudio = client.get("/api/studio").json()
    assert (estudio["studio_name"], estudio["currency"]) == ("Negocio Cambiado", "S/")
    assert "Negocio Cambiado" in client.get("/manifest.webmanifest").json()["name"]
    ics = client.get("/calendar.ics/ficha")
    assert "America/Lima" in ics.text, ics.status_code

    from backend.services.agent import _fallback_reply

    with SessionLocal() as db:
        assert "Negocio Cambiado" in _fallback_reply("hola", db)
        assert str(business.zone(db)) == "America/Lima"


def test_logo_se_guarda_en_el_perfil(client, auth):
    imagen = BytesIO()
    Image.new("RGB", (900, 600), "red").save(imagen, "JPEG")
    assert client.get("/api/business/logo").status_code == 404

    subida = client.post("/api/admin/business/logo", headers=auth, files={"file": ("logo.jpg", imagen.getvalue(), "image/jpeg")})
    malo = client.post("/api/admin/business/logo", headers=auth, files={"file": ("logo.jpg", b"no es imagen", "image/jpeg")})

    assert subida.status_code == 200, subida.text
    assert malo.status_code == 422
    assert client.get("/api/business/logo").headers["content-type"] == "image/png"
    with SessionLocal() as db:
        assert business.profile(db).logo_url.startswith("/api/business/logo")


def test_nadie_lee_los_datos_del_negocio_fuera_del_perfil():
    directo = re.compile(r"settings\.(STUDIO_NAME|CURRENCY|CALENDAR_TIMEZONE)\b|ZoneInfo\([\"']America/")
    culpables = [
        f"{archivo.relative_to(BACKEND)}:{numero}"
        for archivo in BACKEND.rglob("*.py")
        if archivo.name not in ("business.py", "config.py")
        for numero, linea in enumerate(archivo.read_text(encoding="utf-8").splitlines(), 1)
        if directo.search(linea)
    ]

    assert culpables == []
