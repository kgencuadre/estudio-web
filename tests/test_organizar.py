"""P068: no leídos, fijar, silenciar, archivar, bloquear, etiquetas y sus contadores."""
from backend.database import SessionLocal
from backend.models import Conversation, Message
from backend.services import inbox, push_notifications

ZERO = {"unread": 0, "pinned": 0, "muted": 0, "archived": 0, "blocked": 0, "labels": {}}


def _chat(session_key: str, *texts: str) -> int:
    with SessionLocal() as db:
        conv = Conversation(channel="web", session_key=session_key, contact_name=session_key)
        db.add(conv)
        db.flush()
        for text in texts:
            inbox.add_message(db, conv.id, role="user", content=text)
        db.commit()
        return conv.id


def _chats(client, auth) -> list[dict]:
    return client.get("/api/admin/conversations", headers=auth).json()


def _one(client, auth, conv_id: int) -> dict:
    return next(c for c in _chats(client, auth) if c["id"] == conv_id)


def _counts(client, auth) -> dict:
    return client.get("/api/admin/inbox/counts", headers=auth).json()


def _organize(client, auth, conv_id: int, **body):
    result = client.patch(f"/api/admin/inbox/conversations/{conv_id}", headers=auth, json=body)
    assert result.status_code == 200, result.text
    return result


def test_no_leidos_se_cuentan_y_se_quitan_al_leer(client, auth):
    first = _chat("web-a", "Hola", "¿Hay hora?")
    _chat("web-b", "Buenas")
    assert _one(client, auth, first)["unread"] == 2
    assert _counts(client, auth) == {**ZERO, "unread": 2}

    last = _one(client, auth, first)["messages"][-1]["id"]
    _organize(client, auth, first, read_up_to=last)
    assert _one(client, auth, first)["unread"] == 0
    assert _counts(client, auth)["unread"] == 1


def test_un_mensaje_posterior_a_lo_leido_sigue_sin_leer(client, auth):
    conv = _chat("web-carrera", "Uno", "Dos")
    first = _one(client, auth, conv)["messages"][0]["id"]
    _organize(client, auth, conv, read_up_to=first)
    assert _one(client, auth, conv)["unread"] == 1


def test_contestar_da_el_chat_por_leido(client, auth):
    conv = _chat("web-propias", "Hola")
    _organize(client, auth, conv, unread=True)
    client.post(f"/api/admin/conversations/{conv}/reply", headers=auth, json={"message": "Hola, dime"})
    chat = _one(client, auth, conv)
    assert (chat["unread"], chat["marked_unread"]) == (0, False)


def test_marcar_como_no_leido_y_volver_a_leer(client, auth):
    conv = _chat("web-marca", "Hola")
    _organize(client, auth, conv, unread=False)
    assert _counts(client, auth)["unread"] == 0
    _organize(client, auth, conv, unread=True)
    assert _one(client, auth, conv)["marked_unread"] is True
    assert _counts(client, auth)["unread"] == 1
    _organize(client, auth, conv, unread=False)
    assert _one(client, auth, conv)["marked_unread"] is False
    assert _counts(client, auth)["unread"] == 0


def test_fijado_va_arriba_y_ninguna_marca_reordena_la_lista(client, auth):
    old = _chat("web-vieja", "Antigua")
    new = _chat("web-nueva", "Reciente")
    before = _one(client, auth, old)["updated_at"]
    _organize(client, auth, old, muted=True, unread=True)
    assert _one(client, auth, old)["updated_at"] == before

    _organize(client, auth, old, pinned=True)
    assert [c["id"] for c in _chats(client, auth)][:2] == [old, new]
    assert _one(client, auth, old)["updated_at"] == before
    assert _counts(client, auth)["pinned"] == 1
    _organize(client, auth, old, pinned=False)
    assert _counts(client, auth)["pinned"] == 0


def test_un_fijado_antiguo_entra_en_la_primera_pagina(client, auth):
    old = _chat("web-fijo", "Antigua")
    _chat("web-otro", "Reciente")
    _organize(client, auth, old, pinned=True)
    page = client.get("/api/admin/conversations?limit=1", headers=auth).json()
    assert [c["id"] for c in page] == [old]


def test_silenciado_no_avisa_ni_suma_al_contador(client, auth, monkeypatch):
    sent: list[int] = []
    monkeypatch.setattr(push_notifications, "notify_incoming_chat", lambda db, conv, text="": sent.append(conv.id))
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Hola"})
    conv = _chats(client, auth)[0]["id"]
    assert sent == [conv]

    _organize(client, auth, conv, muted=True, unread=False)
    client.post("/api/chat", json={"session_id": session, "message": "¿Siguen ahí?"})
    assert sent == [conv]
    assert _one(client, auth, conv)["unread"] == 1
    assert _counts(client, auth) == {**ZERO, "muted": 1}


def test_archivar_saca_el_chat_de_los_pendientes(client, auth):
    conv = _chat("web-archivo", "Hola")
    client.patch(f"/api/admin/conversations/{conv}/archive", headers=auth)
    assert _counts(client, auth) == {**ZERO, "archived": 1}
    client.patch(f"/api/admin/conversations/{conv}/archive", headers=auth)
    assert _counts(client, auth) == {**ZERO, "unread": 1}


def test_bloqueado_no_entra_a_la_bandeja_ni_recibe_respuesta(client, auth):
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Hola"})
    conv = _chats(client, auth)[0]["id"]
    before = _one(client, auth, conv)
    _organize(client, auth, conv, blocked=True)
    assert _counts(client, auth) == {**ZERO, "blocked": 1}

    reply = client.post("/api/chat", json={"session_id": session, "message": "Insisto"}).json()["reply"]
    assert reply == ""
    after = _one(client, auth, conv)
    assert [m["id"] for m in after["messages"]] == [m["id"] for m in before["messages"]]
    assert after["updated_at"] == before["updated_at"]
    with SessionLocal() as db:
        assert db.query(Message).filter(Message.content == "Insisto", Message.hidden.is_(True)).count() == 1

    result = client.post(f"/api/admin/conversations/{conv}/reply", headers=auth, json={"message": "Hola"})
    assert result.status_code == 409, result.text

    _organize(client, auth, conv, blocked=False)
    assert client.post("/api/chat", json={"session_id": session, "message": "Volví"}).json()["reply"]


def test_las_etiquetas_se_cuentan_por_nombre(client, auth):
    one, two = _chat("web-e1", "Hola"), _chat("web-e2", "Hola")
    for conv, labels in ((one, ["VIP", "Boda"]), (two, ["VIP"])):
        client.patch(f"/api/admin/conversations/{conv}/labels", headers=auth, json={"labels": labels})
    assert _counts(client, auth)["labels"] == {"VIP": 2, "Boda": 1}
    client.patch(f"/api/admin/conversations/{one}/labels", headers=auth, json={"labels": []})
    assert _counts(client, auth)["labels"] == {"VIP": 1}


def test_el_chat_publico_no_ve_como_se_organiza(client, auth):
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Hola"})
    _organize(client, auth, _chats(client, auth)[0]["id"], pinned=True, muted=True, blocked=True, unread=True)
    public = client.get(f"/api/chat/{session}").json()
    assert [public[k] for k in ("pinned", "muted", "blocked", "marked_unread", "unread")] == [False, False, False, False, 0]


def test_organizar_un_chat_que_no_existe_da_404(client, auth):
    result = client.patch("/api/admin/inbox/conversations/999999", headers=auth, json={"pinned": True})
    assert result.status_code == 404
