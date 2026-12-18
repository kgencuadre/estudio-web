"""Mensajero P029: WebSocket /api/app/v1/events (token en el primer mensaje, nunca en la URL)."""
import pytest
from starlette.websockets import WebSocketDisconnect

from backend import models
from backend.database import SessionLocal
from backend.services import app_live

URL = "/api/app/v1/events"


@pytest.fixture(autouse=True)
def _rapido(monkeypatch):
    monkeypatch.setattr(app_live, "AUTH_TIMEOUT", 0.4)
    monkeypatch.setattr(app_live, "POLL_EVERY", 0.05)
    monkeypatch.setattr(app_live, "REVOKE_CHECK_EVERY", 0.2)
    app_live._open.clear()


def _entrar(client, nombre="Móvil de prueba"):
    return client.post("/api/app/v1/login", json={"username": "", "password": "audit-only-password", "device_name": nombre}).json()


def _chat():
    with SessionLocal() as db:
        conv = models.Conversation(channel="web", session_key="ws1", phone="1", contact_name="Ana")
        db.add(conv)
        db.commit()
        return conv.id


def _mensaje(conv_id, texto="hola"):
    with SessionLocal() as db:
        msg = models.Message(conversation_id=conv_id, role="user", content=texto)
        db.add(msg)
        db.commit()
        return msg.id


def _abrir(ws, token, last_seq=0):
    ws.send_json({"type": "auth", "token": token, "last_seq": last_seq})


def _cierre(ws) -> int:
    with pytest.raises(WebSocketDisconnect) as info:
        while True:
            ws.receive_json()
    return info.value.code


def _siguiente_evento(ws):
    while True:
        data = ws.receive_json()
        if data.get("type") != "ping":
            return data


def test_sin_mensaje_de_acceso_se_cierra(client):
    with client.websocket_connect(URL) as ws:
        assert _cierre(ws) == 4401


def test_token_falso_se_cierra_con_4401(client):
    with client.websocket_connect(URL) as ws:
        _abrir(ws, "no-es-un-token")
        assert _cierre(ws) == 4401


def test_primer_mensaje_mal_formado_se_cierra(client):
    with client.websocket_connect(URL) as ws:
        ws.send_json({"hola": 1})
        assert _cierre(ws) == 4401


def test_el_token_en_la_url_no_sirve(client):
    token = _entrar(client)["device_token"]
    with client.websocket_connect(f"{URL}?token={token}") as ws:
        assert _cierre(ws) == 4401


def test_con_token_recibe_un_mensaje_nuevo_creado_despues(client):
    token = _entrar(client)["device_token"]
    conv_id = _chat()
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=_ultimo())
        _mensaje(conv_id, "buenas tardes")
        visto = []
        while "message.new" not in visto:
            evento = _siguiente_evento(ws)
            visto.append(evento["type"])
        assert evento["data"]["message"]["content"] == "buenas tardes"
        assert evento["data"]["conversation_id"] == conv_id


def _ultimo():
    with SessionLocal() as db:
        fila = db.query(models.AppEvent).order_by(models.AppEvent.seq.desc()).first()
        return fila.seq if fila else 0


def test_manda_lo_pendiente_desde_last_seq_y_en_orden(client):
    token = _entrar(client)["device_token"]
    conv_id = _chat()
    _mensaje(conv_id, "uno")
    desde = _ultimo()
    _mensaje(conv_id, "dos")
    _mensaje(conv_id, "tres")
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=desde)
        recibidos = []
        while len([e for e in recibidos if e["type"] == "message.new"]) < 2:
            recibidos.append(_siguiente_evento(ws))
    assert [e["seq"] for e in recibidos] == sorted(e["seq"] for e in recibidos)
    assert all(e["seq"] > desde for e in recibidos)
    textos = [e["data"]["message"]["content"] for e in recibidos if e["type"] == "message.new"]
    assert textos == ["dos", "tres"]


def test_last_seq_de_otro_servidor_pide_reset(client):
    token = _entrar(client)["device_token"]
    _mensaje(_chat())
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=_ultimo() + 500)
        assert _siguiente_evento(ws) == {"type": "reset", "seq": _ultimo()}


def test_si_los_eventos_pedidos_ya_no_estan_pide_reset(client):
    token = _entrar(client)["device_token"]
    conv_id = _chat()
    _mensaje(conv_id)
    with SessionLocal() as db:
        primero = db.query(models.AppEvent).order_by(models.AppEvent.seq).first().seq
        db.query(models.AppEvent).filter(models.AppEvent.seq <= primero + 1).delete()
        db.commit()
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=0)
        assert _siguiente_evento(ws)["type"] == "reset"


def test_manda_un_ping_periodico(client, monkeypatch):
    monkeypatch.setattr(app_live, "PING_EVERY", 0.2)
    token = _entrar(client)["device_token"]
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=_ultimo())
        assert ws.receive_json() == {"type": "ping"}
        ws.send_json({"type": "pong"})
        assert ws.receive_json() == {"type": "ping"}


def test_revocar_el_movil_cierra_la_conexion_con_4401(client, auth):
    sesion = _entrar(client)
    with client.websocket_connect(URL) as ws:
        _abrir(ws, sesion["device_token"], last_seq=_ultimo())
        assert client.delete(f"/api/admin/app/devices/{sesion['device_id']}", headers=auth).status_code == 200
        assert _cierre(ws) == 4401


def test_tope_de_conexiones_por_persona(client, monkeypatch):
    monkeypatch.setattr(app_live, "MAX_PER_PERSON", 2)
    token = _entrar(client)["device_token"]
    with client.websocket_connect(URL) as uno, client.websocket_connect(URL) as dos:
        _abrir(uno, token, last_seq=_ultimo())
        _abrir(dos, token, last_seq=_ultimo())
        with client.websocket_connect(URL) as tres:
            _abrir(tres, token, last_seq=_ultimo())
            assert _cierre(tres) == 4429
        _mensaje(_chat())
        assert _siguiente_evento(uno)["seq"] > 0  # las otras dos siguen vivas
    assert app_live._open == {}  # al cerrarse no queda ninguna contada


def test_el_token_no_aparece_en_los_registros(client, caplog):
    token = _entrar(client)["device_token"]
    with caplog.at_level("DEBUG"):
        with client.websocket_connect(URL) as ws:
            _abrir(ws, token, last_seq=_ultimo())
            _mensaje(_chat())
            _siguiente_evento(ws)
    assert token not in caplog.text


def test_un_mensaje_enorme_corta_la_conexion(client):
    token = _entrar(client)["device_token"]
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=_ultimo())
        ws.send_text("x" * 5000)
        assert _cierre(ws) == 1009


def test_sin_pong_ni_nada_se_cierra_la_conexion(client, monkeypatch):
    monkeypatch.setattr(app_live, "PING_EVERY", 0.1)
    token = _entrar(client)["device_token"]
    with client.websocket_connect(URL) as ws:
        _abrir(ws, token, last_seq=_ultimo())
        assert _cierre(ws) == 1011


def test_tope_de_conexiones_esperando_acceso(client, monkeypatch):
    monkeypatch.setattr(app_live, "MAX_AUTHENTICATING", 0)
    with client.websocket_connect(URL) as ws:
        assert _cierre(ws) == 4429
