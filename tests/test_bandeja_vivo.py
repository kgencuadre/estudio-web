"""P064: la bandeja se entera sola de lo nuevo y abre rápido aunque haya miles de mensajes."""
import time

from backend.database import SessionLocal
from backend.models import Conversation, Message

LISTA = "/api/admin/conversations"
CAMBIOS = "/api/admin/inbox/changes"


def _chat(key: str, total: int = 1) -> int:
    with SessionLocal() as db:
        conv = Conversation(channel="web", session_key=key)
        db.add(conv)
        db.flush()
        db.add_all(Message(conversation_id=conv.id, role="user", content=f"m{i}") for i in range(total))
        db.commit()
        return conv.id


def _cursor(client, headers) -> str:
    response = client.get(CAMBIOS, headers=headers)
    assert response.status_code == 200
    return response.json()["cursor"]


def test_la_lista_trae_solo_los_ultimos_mensajes_y_los_anteriores_se_piden(client, auth):
    conv_id = _chat("largo", 120)

    [conv] = client.get(LISTA, headers=auth).json()
    assert conv["message_count"] == 120
    assert [m["content"] for m in conv["messages"]] == [f"m{i}" for i in range(70, 120)]

    first = conv["messages"][0]["id"]
    older = client.get(f"/api/admin/inbox/conversations/{conv_id}/messages?before={first}", headers=auth).json()
    assert [m["content"] for m in older] == [f"m{i}" for i in range(20, 70)]


def test_la_lista_se_pide_por_paginas_con_lo_mas_reciente_primero(client, auth):
    old, new = _chat("viejo"), _chat("nuevo")

    assert [c["id"] for c in client.get(f"{LISTA}?limit=1", headers=auth).json()] == [new]

    # Escribir en el chat viejo lo sube al primer lugar.
    client.post(f"{LISTA}/{old}/reply", headers=auth, json={"message": "hola"})
    assert [c["id"] for c in client.get(LISTA, headers=auth).json()] == [old, new]


def test_el_cursor_cambia_con_mensajes_nuevos_y_con_estados(client, auth):
    _chat("cursor")
    start = _cursor(client, auth)
    assert _cursor(client, auth) == start

    with SessionLocal() as db:
        db.query(Message).one().status = "leido"
        db.commit()

    assert _cursor(client, auth) != start


def test_cinco_mil_mensajes_abren_en_menos_de_un_segundo(client, auth):
    _chat("enorme", 5000)

    began = time.monotonic()
    response = client.get(LISTA, headers=auth)

    assert time.monotonic() - began < 1
    assert response.json()[0]["message_count"] == 5000


def test_cambios_y_anteriores_piden_sesion(client):
    assert client.get(CAMBIOS).status_code == 401
    assert client.get("/api/admin/inbox/conversations/1/messages?before=9").status_code == 401
