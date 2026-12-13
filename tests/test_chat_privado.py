"""P010: el chat web es privado, con mensajes acotados y límite por IP."""
import pytest

from backend.services import rate_limit


@pytest.fixture(autouse=True)
def clean_limits():
    rate_limit._BUCKETS.clear()
    yield
    rate_limit._BUCKETS.clear()


def new_session(client) -> str:
    response = client.post("/api/chat/session")
    assert response.status_code == 200, response.text
    return response.json()["session_id"]


def test_el_servidor_entrega_sesiones_largas_y_distintas(client):
    first, second = new_session(client), new_session(client)
    assert first != second and len(first) > 60 and "." in first


@pytest.mark.parametrize("fake", ["s_abc12345", "audit-web", "x" * 40 + "." + "0" * 64, "a.ñ"])
def test_una_sesion_inventada_o_sin_firma_no_existe(client, fake):
    assert client.get(f"/api/chat/{fake}").status_code == 404
    assert client.post("/api/chat", json={"session_id": fake, "message": "Hola"}).status_code == 404
    image = {"image": ("a.png", b"x", "image/png")}
    assert client.post(f"/api/chat/{fake}/image", files=image).status_code == 404


def test_cambiar_la_firma_no_abre_el_historial_de_otro(client):
    token = new_session(client)
    tampered = token[:-1] + ("0" if token[-1] != "0" else "1")
    assert client.get(f"/api/chat/{tampered}").status_code == 404


def test_el_historial_propio_sigue_cargando(client):
    token = new_session(client)
    assert client.get(f"/api/chat/{token}").json() is None
    sent = client.post("/api/chat", json={"session_id": token, "message": "Hola"})
    assert sent.status_code == 200, sent.text
    history = client.get(f"/api/chat/{token}").json()
    assert history["messages"][0]["content"] == "Hola"


@pytest.mark.parametrize("message", ["a" * 500_000, "a" * 4001, "   "])
def test_un_mensaje_enorme_o_vacio_se_rechaza(client, message):
    response = client.post("/api/chat", json={"session_id": new_session(client), "message": message})
    assert response.status_code == 422
    assert "message" in response.json()["fields"]


def test_pedir_sesiones_sin_parar_se_frena(client):
    codes = [client.post("/api/chat/session").status_code for _ in range(12)]
    assert codes[0] == 200 and codes[-1] == 429


def test_la_prueba_del_panel_tiene_su_propia_sesion(client, auth):
    assert client.get("/api/admin/ai-test/session").status_code == 401
    token = client.get("/api/admin/ai-test/session", headers=auth).json()["session_id"]
    assert client.post("/api/chat", json={"session_id": token, "message": "Hola"}).status_code == 200
    assert client.post("/api/admin/ai-test/reset", headers=auth).status_code == 200
    assert client.get(f"/api/chat/{token}").json() is None
