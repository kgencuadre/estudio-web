"""Mensajero P019: GET /api/app/v1/hello, el saludo sin sesión de la API para móviles."""
from tests.contract.schema_check import load, problems


def test_hello_cumple_el_contrato_sin_sesion(client):
    res = client.get("/api/app/v1/hello")
    assert res.status_code == 200
    assert problems(res.json(), load("hello")) == []


def test_hello_dice_el_nombre_del_estudio_y_api_1(client):
    data = client.get("/api/app/v1/hello").json()
    assert data["api"] == 1
    assert data["studio_name"] == "Estudio de Prueba"
    assert data["features"] == []


def test_hello_no_expone_nada_mas(client):
    data = client.get("/api/app/v1/hello").json()
    assert set(data) == {"api", "server_version", "studio_name", "features"}
    texto = client.get("/api/app/v1/hello").text.lower()
    for secreto in ("audit-only", "token", "password", "/api/admin", "rubro"):
        assert secreto not in texto


def test_hello_limita_las_consultas_por_minuto(client):
    codigos = [client.get("/api/app/v1/hello").status_code for _ in range(61)]
    assert codigos[:60] == [200] * 60
    assert codigos[60] == 429
