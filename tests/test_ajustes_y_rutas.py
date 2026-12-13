"""P011: los ajustes solo guardan valores reales y la API no finge existir."""
import pytest

SITE = "/api/admin/site-settings"
EMAIL = "/api/admin/email-config"


@pytest.mark.parametrize("data,field", [
    ({"timezone": "Marte/Base"}, "timezone"),
    ({"timezone": "../etc/passwd"}, "timezone"),
    ({"currency": "patatas"}, "currency"),
])
def test_zona_o_moneda_inventada_no_se_guarda(client, auth, data, field):
    before = client.get(SITE, headers=auth).json()
    response = client.put(SITE, json=data, headers=auth)
    assert response.status_code == 422, response.text
    assert field in response.json()["fields"]
    assert client.get(SITE, headers=auth).json()[field] == before[field]


@pytest.mark.parametrize("port", [-1, 0, 65536])
def test_puerto_smtp_imposible_no_se_guarda(client, auth, port):
    before = client.get(EMAIL, headers=auth).json()["smtp_port"]
    response = client.put(EMAIL, json={"smtp_port": port}, headers=auth)
    assert response.status_code == 422, response.text
    assert client.get(EMAIL, headers=auth).json()["smtp_port"] == before


@pytest.mark.parametrize("currency,timezone", [
    ("$", "America/Santiago"), ("€", "Europe/Madrid"), ("usd", "America/Caracas"), ("", ""),
])
def test_valores_reales_se_guardan(client, auth, currency, timezone):
    original = client.get(SITE, headers=auth).json()
    response = client.put(SITE, json={"currency": currency, "timezone": timezone}, headers=auth)
    assert response.status_code == 200, response.text
    client.put(SITE, json={"currency": original["currency"], "timezone": original["timezone"]}, headers=auth)


@pytest.mark.parametrize("method,path", [
    ("get", "/api/nada"), ("post", "/api/nada"), ("delete", "/api/admin/nada/1"), ("get", "/api"),
])
def test_ruta_de_api_desconocida_da_404_en_json(client, method, path):
    response = client.request(method, path)
    assert response.status_code == 404, response.text
    assert response.headers["content-type"].startswith("application/json")
    assert response.json()["detail"]
