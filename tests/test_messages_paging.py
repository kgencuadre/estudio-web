"""Mensajero P026: historial de mensajes por páginas."""
from backend import models
from backend.database import SessionLocal

TOTAL = 2000


def _crear():
    with SessionLocal() as db:
        conv = models.Conversation(channel="web", session_key="m1", phone="1", contact_name="C")
        db.add(conv)
        db.flush()
        for n in range(TOTAL):
            db.add(models.Message(
                conversation_id=conv.id, role="user", content=f"m{n}", hidden=(n % 10 == 0),
            ))
        db.commit()
        return conv.id


def _url(conv_id):
    return f"/api/admin/inbox/conversations/{conv_id}/messages"


def _recorrer(client, auth, conv_id, limite):
    vistos, before = [], 10**9
    while True:
        res = client.get(_url(conv_id), params={"before": before, "limit": limite}, headers=auth)
        assert res.status_code == 200
        pagina = res.json()
        if not pagina:
            return vistos
        ids = [m["id"] for m in pagina]
        assert ids == sorted(ids)
        vistos = ids + vistos
        before = ids[0]


def test_2000_mensajes_en_paginas_sin_huecos_y_sin_ocultos(client, auth):
    conv_id = _crear()
    vistos = _recorrer(client, auth, conv_id, 100)
    with SessionLocal() as db:
        esperados = [m.id for m in db.query(models.Message)
                     .filter(models.Message.conversation_id == conv_id, models.Message.hidden.is_(False))
                     .order_by(models.Message.id)]
    assert len(esperados) == 1800
    assert vistos == esperados


def test_sin_limit_son_50_como_hoy(client, auth):
    conv_id = _crear()
    res = client.get(_url(conv_id), params={"before": 10**9}, headers=auth)
    assert len(res.json()) == 50


def test_limit_fuera_de_rango_da_422(client, auth):
    conv_id = _crear()
    for limite in (0, 101, -1):
        assert client.get(_url(conv_id), params={"before": 10**9, "limit": limite}, headers=auth).status_code == 422
