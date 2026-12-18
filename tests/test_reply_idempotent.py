"""Mensajero P027: reintentar un envío (seguido o a la vez) no duplica el mensaje ni la salida al canal."""
import asyncio
from datetime import datetime, timezone

import httpx
import pytest

from backend import models
from backend.database import SessionLocal

CLIENT_ID = "6f1d3c1e-2b0a-4c53-9a77-0d1f2e3a4b5c"


@pytest.fixture
def canal(monkeypatch):
    llamadas = []

    async def falso(phone, text):
        llamadas.append(text)
        await asyncio.sleep(0.05)  # deja que el otro envío llegue mientras este no termina
        return {"sent": True}

    monkeypatch.setattr("backend.services.delivery.send_whatsapp_text", falso)
    return llamadas


@pytest.fixture
def chat(client, auth):
    with SessionLocal() as db:
        conv = models.Conversation(channel="whatsapp", session_key="wa:5491100000001", phone="5491100000001",
                                   contact_name="Cliente")
        db.add(conv)
        db.flush()
        db.add(models.Message(conversation_id=conv.id, role="user", content="hola",
                              created_at=datetime.now(timezone.utc)))
        db.commit()
        return conv.id


def _mensajes(conv_id):
    with SessionLocal() as db:
        return db.query(models.Message).filter(
            models.Message.conversation_id == conv_id, models.Message.role == "assistant").count()


def test_dos_envios_seguidos_son_un_mensaje_y_una_llamada(client, auth, chat, canal):
    url = f"/api/admin/conversations/{chat}/reply"
    cuerpo = {"message": "Buen día", "client_id": CLIENT_ID}
    primero = client.post(url, headers=auth, json=cuerpo)
    segundo = client.post(url, headers=auth, json=cuerpo)
    assert primero.status_code == segundo.status_code == 200
    assert segundo.json()["ok"] is True
    assert _mensajes(chat) == 1 and len(canal) == 1


def test_dos_envios_a_la_vez_son_un_mensaje_y_una_llamada(client, auth, chat, canal):
    from backend.main import app

    async def disparar():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://test") as http:
            url = f"/api/admin/conversations/{chat}/reply"
            cuerpo = {"message": "Buen día", "client_id": CLIENT_ID}
            return await asyncio.gather(*[http.post(url, headers=auth, json=cuerpo) for _ in range(5)])

    respuestas = asyncio.run(disparar())
    assert [r.status_code for r in respuestas] == [200] * 5
    assert _mensajes(chat) == 1 and len(canal) == 1


def test_otro_client_id_es_otro_mensaje(client, auth, chat, canal):
    url = f"/api/admin/conversations/{chat}/reply"
    client.post(url, headers=auth, json={"message": "Uno", "client_id": CLIENT_ID})
    client.post(url, headers=auth, json={"message": "Dos", "client_id": CLIENT_ID[:-1] + "d"})
    assert _mensajes(chat) == 2 and len(canal) == 2


def test_si_el_canal_falla_se_puede_reintentar_con_el_mismo_client_id(client, auth, chat, monkeypatch):
    estado = {"ok": False, "n": 0}

    async def inestable(phone, text):
        estado["n"] += 1
        return {"sent": estado["ok"], "reason": "caído"}

    monkeypatch.setattr("backend.services.delivery.send_whatsapp_text", inestable)
    url = f"/api/admin/conversations/{chat}/reply"
    cuerpo = {"message": "Buen día", "client_id": CLIENT_ID}
    assert client.post(url, headers=auth, json=cuerpo).status_code == 502
    estado["ok"] = True
    assert client.post(url, headers=auth, json=cuerpo).status_code == 200
    assert _mensajes(chat) == 1 and estado["n"] == 2
