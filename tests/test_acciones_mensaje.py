"""P067: citar, reenviar, reaccionar, destacar y quitar mensajes de la bandeja."""
from backend.database import SessionLocal
from backend.models import Conversation, Message
from backend.services import inbox

PDF = b"%PDF-1.4\n%inventado\n"


def _chat(session_key: str, channel: str = "web", phone: str = "", text: str = "Hola, ¿tienen hora?") -> tuple[int, int]:
    with SessionLocal() as db:
        conv = Conversation(channel=channel, session_key=session_key, phone=phone, contact_name=session_key)
        db.add(conv)
        db.flush()
        message = inbox.add_message(db, conv.id, role="user", content=text)
        db.commit()
        return conv.id, message.id


def _thread(client, auth, conv_id: int) -> list[dict]:
    chats = client.get("/api/admin/conversations", headers=auth).json()
    return next(c for c in chats if c["id"] == conv_id)["messages"]


def test_responder_citando_un_mensaje_del_chat(client, auth):
    conv, message = _chat("web-cita")
    result = client.post(f"/api/admin/conversations/{conv}/reply", headers=auth, json={"message": "Sí", "reply_to_id": message})
    assert result.status_code == 200, result.text
    assert _thread(client, auth, conv)[-1]["reply_to_id"] == message

    files = {"file": ("hora.pdf", PDF, "application/pdf")}
    result = client.post(f"/api/admin/conversations/{conv}/reply-file", headers=auth, files=files, data={"reply_to_id": str(message)})
    assert result.status_code == 200, result.text
    assert _thread(client, auth, conv)[-1]["reply_to_id"] == message


def test_no_se_puede_citar_un_mensaje_de_otro_chat(client, auth):
    conv, _ = _chat("web-uno")
    _, foreign = _chat("web-dos")
    result = client.post(f"/api/admin/conversations/{conv}/reply", headers=auth, json={"message": "Sí", "reply_to_id": foreign})
    assert result.status_code == 400, result.text
    assert len(_thread(client, auth, conv)) == 1


def test_reaccionar_y_destacar_se_puede_deshacer(client, auth):
    conv, message = _chat("web-reaccion")
    url = f"/api/admin/inbox/messages/{message}"
    assert client.patch(url, headers=auth, json={"reaction": "👍", "starred": True}).status_code == 200
    assert _thread(client, auth, conv)[0]["meta"] == {"reaction": "👍", "starred": True}
    assert client.patch(url, headers=auth, json={"reaction": "", "starred": False}).status_code == 200
    assert _thread(client, auth, conv)[0]["meta"] == {}


def test_fijar_un_mensaje_se_puede_deshacer_y_el_chat_publico_no_lo_ve(client, auth):
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Dirección del estudio"})
    chat = client.get("/api/admin/conversations", headers=auth).json()[0]
    message = chat["messages"][0]["id"]
    url = f"/api/admin/inbox/messages/{message}"
    assert client.patch(url, headers=auth, json={"pinned": True}).status_code == 200
    assert _thread(client, auth, chat["id"])[0]["meta"] == {"pinned": True}
    assert client.get(f"/api/chat/{session}").json()["messages"][0]["meta"] == {}
    assert client.patch(url, headers=auth, json={"pinned": False}).status_code == 200
    assert _thread(client, auth, chat["id"])[0]["meta"] == {}


def test_quitar_de_la_bandeja_no_borra_el_mensaje_del_cliente(client, auth):
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Mensaje que sobra"})
    chat = client.get("/api/admin/conversations", headers=auth).json()[0]
    first = chat["messages"][0]["id"]
    assert client.patch(f"/api/admin/inbox/messages/{first}", headers=auth, json={"hidden": True}).status_code == 200

    after = client.get("/api/admin/conversations", headers=auth).json()[0]
    assert first not in [m["id"] for m in after["messages"]]
    assert after["message_count"] == chat["message_count"] - 1
    older = client.get(f"/api/admin/inbox/conversations/{chat['id']}/messages?before={first + 100}", headers=auth).json()
    assert first not in [m["id"] for m in older]
    assert first in [m["id"] for m in client.get(f"/api/chat/{session}").json()["messages"]]
    with SessionLocal() as db:
        assert db.get(Message, first) is not None


def test_el_chat_publico_ve_la_reaccion_pero_no_lo_destacado(client, auth):
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Hola"})
    message = client.get("/api/admin/conversations", headers=auth).json()[0]["messages"][0]["id"]
    client.patch(f"/api/admin/inbox/messages/{message}", headers=auth, json={"reaction": "❤️", "starred": True})
    public = client.get(f"/api/chat/{session}").json()["messages"][0]
    assert public["meta"] == {"reaction": "❤️"}


def test_reenviar_texto_y_archivo_a_otro_chat(client, auth):
    source, message = _chat("web-origen", text="Lista de precios")
    target, _ = _chat("wa:sim:56900000001", channel="whatsapp", phone="+56900000001")
    body = {"conversation_id": target, "client_id": "uno"}
    for _ in range(2):  # reintentar no duplica
        result = client.post(f"/api/admin/inbox/messages/{message}/forward", headers=auth, json=body)
        assert result.status_code == 200, result.text
    copies = _thread(client, auth, target)[1:]
    assert [(m["content"], m["role"], m["meta"]) for m in copies] == [("Lista de precios", "assistant", {"forwarded": True})]

    files = {"file": ("precios.pdf", PDF, "application/pdf")}
    client.post(f"/api/admin/conversations/{source}/reply-file", headers=auth, files=files)
    attached = _thread(client, auth, source)[-1]
    result = client.post(f"/api/admin/inbox/messages/{attached['id']}/forward", headers=auth, json={"conversation_id": target})
    assert result.status_code == 200, result.text
    copy = _thread(client, auth, target)[-1]
    assert (copy["attachment_url"], copy["kind"], copy["meta"]["name"]) == (attached["attachment_url"], "documento", "precios.pdf")


def test_reenviar_un_archivo_a_whatsapp_real_avisa_que_no_esta_conectado(client, auth):
    source, _ = _chat("web-foto")
    target, _ = _chat("56900000002", channel="whatsapp", phone="+56900000002")
    client.post(f"/api/admin/conversations/{source}/reply-file", headers=auth, files={"file": ("p.pdf", PDF, "application/pdf")})
    attached = _thread(client, auth, source)[-1]["id"]
    result = client.post(f"/api/admin/inbox/messages/{attached}/forward", headers=auth, json={"conversation_id": target})
    assert result.status_code == 501, result.text
    assert len(_thread(client, auth, target)) == 1


def test_un_mensaje_o_chat_inexistente_responde_404(client, auth):
    _, message = _chat("web-404")
    assert client.patch("/api/admin/inbox/messages/9999", headers=auth, json={"starred": True}).status_code == 404
    assert client.post(f"/api/admin/inbox/messages/{message}/forward", headers=auth, json={"conversation_id": 9999}).status_code == 404
