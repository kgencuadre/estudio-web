"""P009: una galería no acepta datos mal escritos en silencio."""
import pytest

PATH = "/api/admin/galleries"


def galleries(client, auth):
    return client.get(PATH, headers=auth).json()


@pytest.fixture
def created(client, auth):
    ids: list[int] = []

    def create(**data):
        response = client.post(PATH, json={"title": "Cumpleaños de Ñandú", **data}, headers=auth)
        if response.status_code == 200:
            ids.append(response.json()["id"])
        return response

    yield create
    for gallery_id in ids:
        client.delete(f"{PATH}/{gallery_id}", headers=auth)


@pytest.mark.parametrize("data,field", [
    ({"pin": "1234"}, "pin"),
    ({"expires_value": -2, "expires_unit": "days"}, "expires_value"),
    ({"expires_value": 0, "expires_unit": "days"}, "expires_value"),
    ({"expires_value": 2, "expires_unit": "weeks"}, "expires_unit"),
    ({"slug": "../.."}, "slug"),
    ({"title": "   "}, "title"),
])
def test_dato_invalido_no_crea_la_galeria(client, auth, created, data, field):
    before = len(galleries(client, auth))
    response = created(**data)
    assert response.status_code == 422, response.text
    assert field in response.json()["fields"]
    assert len(galleries(client, auth)) == before


def test_el_enlace_queda_en_letras_simples(created):
    assert created(slug="a b/../Ñ").json()["slug"] == "a-b-n"
    assert created().json()["slug"].startswith("cumpleanos-de-nandu-")


def test_al_cambiar_tampoco_se_cuela(client, auth, created):
    gallery = created().json()
    for data in ({"pin": "1"}, {"expires_value": -1, "expires_unit": "weeks"}):
        response = client.patch(f"{PATH}/{gallery['id']}", json=data, headers=auth)
        assert response.status_code == 422, response.text
    saved = next(g for g in galleries(client, auth) if g["id"] == gallery["id"])
    assert saved["expires_at"] is None and not saved["has_pin"]


def test_lo_que_manda_la_pantalla_sigue_valiendo(client, auth, created):
    response = created(client_id=None, event_date="", access_pin="1234", expires_value=None,
                       expires_unit="", allow_download=True)
    assert response.status_code == 200, response.text
    gallery_id = response.json()["id"]
    for data in ({"expires_value": 3, "expires_unit": "months", "clear_expiration": False},
                 {"expires_value": None, "expires_unit": None, "clear_expiration": True},
                 {"allow_download": False}, {"access_pin": ""}):
        assert client.patch(f"{PATH}/{gallery_id}", json=data, headers=auth).status_code == 200
