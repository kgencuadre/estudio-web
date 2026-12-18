"""Mensajero P032: cada ruta de la API v1 contestando datos de ejemplo cumple su esquema.

`push.schema.json` espera su ruta (PUT /devices/me/push); entra aquí cuando exista.
"""
import pytest

from backend import models
from backend.database import SessionLocal
from backend.services import app_pairing
from tests.contract.schema_check import load, problems

V1 = "/api/app/v1"
CLAVE = {"username": "", "password": "audit-only-password", "device_name": "Contrato"}


@pytest.fixture(autouse=True)
def _limpiar_codigos():
    app_pairing._live.clear()
    app_pairing._failures.clear()
    yield
    app_pairing._live.clear()
    app_pairing._failures.clear()


def _cumple(valor, nombre):
    assert problems(valor, load(nombre)) == [], f"{nombre}: {problems(valor, load(nombre))}"


def _movil(client):
    datos = client.post(f"{V1}/login", json=CLAVE).json()
    return datos, {"Authorization": f"Bearer {datos['device_token']}"}


def _chat_con_mensajes(cuantos=3):
    with SessionLocal() as db:
        chat = models.Conversation(session_key="contrato-1", channel="web")
        db.add(chat)
        db.flush()
        for n in range(cuantos):
            db.add(models.Message(conversation_id=chat.id, role="user", content=f"hola {n}"))
        db.commit()
        return chat.id, [m.id for m in db.query(models.Message).order_by(models.Message.id)]


def test_hello(client):
    respuesta = client.get(f"{V1}/hello")
    assert respuesta.status_code == 200
    _cumple(respuesta.json(), "hello")


def test_login_y_pair(client, auth):
    entrada = client.post(f"{V1}/login", json=CLAVE)
    assert entrada.status_code == 200
    _cumple(entrada.json(), "login")
    codigo = client.post("/api/admin/app/pair", headers=auth)
    assert codigo.status_code == 200
    _cumple(codigo.json(), "pair_create")
    canje = client.post(f"{V1}/pair", json={"code": codigo.json()["code"], "device_name": "Otro"})
    assert canje.status_code == 200
    _cumple(canje.json(), "login")


def test_moviles_del_panel(client, auth):
    _movil(client)
    lista = client.get("/api/admin/app/devices", headers=auth)
    assert lista.status_code == 200 and lista.json()
    _cumple(lista.json(), "devices")


def test_bandeja_con_token_de_movil(client):
    _datos, cab = _movil(client)
    chat_id, ids = _chat_con_mensajes()
    chats = client.get("/api/admin/conversations", headers=cab)
    assert chats.status_code == 200 and chats.json()
    _cumple(chats.json(), "conversations")
    mensajes = client.get(f"/api/admin/inbox/conversations/{chat_id}/messages",
                          params={"before": ids[-1] + 1, "limit": 2}, headers=cab)
    assert mensajes.status_code == 200 and len(mensajes.json()) == 2
    _cumple(mensajes.json(), "messages")


def test_responder_con_token_de_movil(client, monkeypatch):
    _datos, cab = _movil(client)
    chat_id, _ids = _chat_con_mensajes(1)
    respuesta = client.post(f"/api/admin/conversations/{chat_id}/reply",
                            json={"message": "gracias", "client_id": "c-1"}, headers=cab)
    assert respuesta.status_code == 200, respuesta.text
    _cumple(respuesta.json(), "reply")


def test_eventos_perdidos_y_cada_evento(client):
    _datos, cab = _movil(client)
    _chat_con_mensajes(2)
    pedido = client.get(f"{V1}/events/since", params={"seq": 0}, headers=cab)
    assert pedido.status_code == 200
    _cumple(pedido.json(), "events_since")
    tipos = {evento["type"] for evento in pedido.json()["events"]}
    assert "message.new" in tipos
    for evento in pedido.json()["events"]:
        _cumple(evento, "event_" + evento["type"].replace(".", "_"))


@pytest.mark.parametrize("metodo,ruta,cuerpo,codigo", [
    ("get", f"{V1}/events/since?seq=0", None, 401),
    ("get", f"{V1}/media/1", None, 401),
    ("post", f"{V1}/login", {"username": "x", "password": "mal", "device_name": "M"}, 401),
    ("post", f"{V1}/pair", {"code": "000000", "device_name": "M"}, 401),
    ("get", f"{V1}/events/since?seq=-1", "movil", 422),
])
def test_los_errores_traen_detail(client, metodo, ruta, cuerpo, codigo):
    cab = _movil(client)[1] if cuerpo == "movil" else {}
    respuesta = getattr(client, metodo)(ruta, headers=cab, **({"json": cuerpo} if isinstance(cuerpo, dict) else {}))
    assert respuesta.status_code == codigo
    if codigo != 422:
        _cumple(respuesta.json(), "error")
