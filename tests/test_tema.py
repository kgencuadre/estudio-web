"""P019: color de marca y tema de la web, configurables y validados."""
import pytest
from sqlalchemy import create_engine, inspect, text

from backend import models  # noqa: F401  (registra las tablas)
from backend.migrations import apply_migrations

SITE = "/api/admin/site-settings"


def _public(client) -> dict:
    return client.get("/api/studio").json()["content"]


def test_por_defecto_la_web_es_oscura_con_el_color_actual(client):
    content = _public(client)
    assert (content["brand_color"], content["site_theme"]) == ("#fbbf24", "dark")


def test_color_y_tema_elegidos_llegan_a_la_web(client, auth):
    response = client.put(SITE, json={"brand_color": "#1D4ED8", "site_theme": "light"}, headers=auth)
    assert response.status_code == 200, response.text
    content = _public(client)
    assert (content["brand_color"], content["site_theme"]) == ("#1d4ed8", "light")


@pytest.mark.parametrize("theme", ["dark", "light", "instagram", "facebook"])
def test_cada_tema_disponible_se_guarda_y_llega_a_la_web(client, auth, theme):
    response = client.put(SITE, json={"site_theme": theme}, headers=auth)
    assert response.status_code == 200, response.text
    assert _public(client)["site_theme"] == theme


@pytest.mark.parametrize("data", [
    {"brand_color": "rojo"}, {"brand_color": "#fff"}, {"brand_color": "#1234567"},
    {"brand_color": "#000000;}body{display:none"}, {"site_theme": "morado"},
])
def test_valor_no_permitido_no_se_guarda(client, auth, data):
    before = client.get(SITE, headers=auth).json()
    response = client.put(SITE, json=data, headers=auth)
    assert response.status_code == 422, response.text
    field = next(iter(data))
    assert field in response.json()["fields"]
    assert client.get(SITE, headers=auth).json()[field] == before[field]


def test_base_anterior_recibe_las_columnas_nuevas(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vieja.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE site_settings (id INTEGER PRIMARY KEY, studio_name VARCHAR)"))
        conn.execute(text("INSERT INTO site_settings (id, studio_name) VALUES (1, 'Estudio viejo')"))

    apply_migrations(engine)

    columns = {column["name"] for column in inspect(engine).get_columns("site_settings")}
    assert {"brand_color", "site_theme"} <= columns
    with engine.connect() as conn:
        row = conn.execute(text("SELECT studio_name, brand_color, site_theme FROM site_settings")).one()
    assert tuple(row) == ("Estudio viejo", "#fbbf24", "dark")
