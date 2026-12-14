"""P057: un salón y una tienda instalados en limpio no muestran nada de fotografía."""
import json
import re

import pytest

from backend.config import settings
from backend.database import Base, engine

# «Foto» a secas no cuenta: un producto de tienda también lleva foto.
FOTOGRAFIA = re.compile(
    r"fotogr[aá]f|portafolio|portfolio|retrato|c[aá]mara|galer[ií]a|tus fotos|\bpaquetes?\b|\bestudio\b|\bsesiones\b|\b(tu|una|la) sesi[oó]n\b",
    re.I,
)
# Claves y direcciones que nadie lee como texto.
TECNICAS = {"id", "key", "rubro", "url", "trigger_type", "action", "template_id", "modules", "slug"}


def _textos(valor, donde="", clave=""):
    if isinstance(valor, str):
        if clave not in TECNICAS and not clave.endswith(("_url", "_id")):
            yield donde, valor
    elif isinstance(valor, dict):
        for k, v in valor.items():
            if k not in TECNICAS:
                yield from _textos(v, f"{donde}.{k}", k)
    elif isinstance(valor, list):
        for i, v in enumerate(valor):
            yield from _textos(v, f"{donde}[{i}]", clave)


@pytest.fixture(params=["salon", "tienda"])
def instalado(request, monkeypatch):
    from fastapi.testclient import TestClient

    from backend.main import app
    from backend.services import business, rate_limit

    monkeypatch.setattr(settings, "RUBRO", request.param)
    monkeypatch.setattr(settings, "STUDIO_NAME", "Negocio de Prueba")
    Base.metadata.drop_all(bind=engine)
    rate_limit._BUCKETS.clear()
    with TestClient(app) as client:
        token = client.post("/api/admin/login", json={"password": "audit-only-password"}).json()["token"]
        assert business.profile().rubro == request.param
        yield request.param, client, {"Authorization": f"Bearer {token}"}


def test_instalado_en_limpio_no_muestra_palabras_de_fotografia(instalado):
    rubro, client, auth = instalado
    # Guardar la web crea la fila de ajustes: no debe rellenarla con textos de otro rubro.
    assert client.put("/api/admin/site-settings", json={"address": "Calle 1"}, headers=auth).status_code == 200
    rutas = [
        "/api/studio", "/api/packages", "/api/admin/site-settings", "/api/admin/ai-config",
        "/api/admin/message-content-settings", "/api/admin/automations",
    ]
    hallados = []
    for ruta in rutas:
        respuesta = client.get(ruta, headers=auth)
        assert respuesta.status_code == 200, (ruta, respuesta.text)
        hallados += [f"{ruta}{donde}: {texto[:100]}" for donde, texto in _textos(respuesta.json()) if FOTOGRAFIA.search(texto)]
    for pagina in ("/", "/about", "/chat", "/blog"):
        html = client.get(pagina).text
        hallados += [f"{pagina}: {m.group(0)}" for m in FOTOGRAFIA.finditer(html)]
    assert not hallados, f"{rubro}\n" + "\n".join(hallados)


def test_instalado_en_limpio_trae_servicios_textos_y_modulos_propios(instalado):
    from backend.services import rubros

    rubro, client, _ = instalado
    paquete = rubros.load(rubro)
    assert sorted(p["name"] for p in client.get("/api/packages").json()) == sorted(s.name for s in paquete.services)
    contenido = client.get("/api/studio").json()["content"]
    assert contenido["hero_title"] == paquete.texts["hero_title"]
    assert contenido["modules"]["galerias"] is False
    assert contenido["modules"]["pedidos"] is (rubro == "tienda")
