"""P066: adjuntos del chat (foto, audio, documento) y reenvío sin duplicados."""
from io import BytesIO

import pytest
from PIL import Image

LISTA = "/api/admin/conversations"
AUDIO = b"\x1aE\xdf\xa3" + b"\x00" * 64
PDF = b"%PDF-1.4\n%inventado\n"


def _png() -> bytes:
    out = BytesIO()
    Image.new("RGB", (8, 8), "red").save(out, format="PNG")
    return out.getvalue()


def _conversation(channel: str, key: str, phone: str = "") -> int:
    from backend.database import SessionLocal
    from backend.models import Conversation

    with SessionLocal() as db:
        conv = Conversation(channel=channel, session_key=key, phone=phone)
        db.add(conv)
        db.commit()
        return conv.id


def _messages(conv_id: int) -> list:
    from backend.database import SessionLocal
    from backend.models import Message

    with SessionLocal() as db:
        return db.query(Message).filter(Message.conversation_id == conv_id).order_by(Message.id).all()


def _send(client, auth, conv_id, name, data, mime, **form):
    return client.post(f"{LISTA}/{conv_id}/reply-file", headers=auth, files={"file": (name, data, mime)}, data=form)


@pytest.mark.parametrize("name,data,mime,kind,stored", [
    ("foto.png", _png(), "image/png", "imagen", "image/webp"),
    ("nota.webm", AUDIO, "audio/webm;codecs=opus", "audio", "audio/webm"),
    ("presupuesto.pdf", PDF, "application/pdf", "documento", "application/pdf"),
])
@pytest.mark.parametrize("channel,key", [("web", "web:adj"), ("whatsapp", "wa:sim:adj"), ("instagram", "ig:sim_adj")])
def test_cada_adjunto_se_guarda_y_se_puede_abrir(client, auth, channel, key, name, data, mime, kind, stored):
    conv_id = _conversation(channel, key)
    result = _send(client, auth, conv_id, name, data, mime, caption="Mira esto")
    assert result.status_code == 200, result.text
    [message] = _messages(conv_id)
    assert (message.kind, message.attachment_type, message.content) == (kind, stored, "Mira esto")
    assert message.meta["name"] == name
    served = client.get(message.attachment_url)
    assert served.status_code == 200
    assert served.headers["X-Content-Type-Options"] == "nosniff"
    if kind == "documento":
        assert "attachment" in served.headers["Content-Disposition"]


@pytest.mark.parametrize("name,data,mime,status", [
    ("virus.html", b"<script>1</script>", "text/html", 415),
    ("falso.pdf", b"<script>1</script>", "application/pdf", 415),
    ("falso.webm", b"<html>", "audio/webm", 415),
    ("enorme.pdf", PDF + b"0" * (10 * 1024 * 1024), "application/pdf", 413),
])
def test_un_archivo_no_permitido_no_se_guarda(client, auth, name, data, mime, status):
    conv_id = _conversation("web", "web:malo")
    assert _send(client, auth, conv_id, name, data, mime).status_code == status
    assert _messages(conv_id) == []


@pytest.mark.parametrize("channel,key,phone", [("whatsapp", "wa:56900000001", "56900000001"), ("instagram", "ig:123456", "")])
def test_un_archivo_a_meta_no_finge_haberse_enviado(client, auth, channel, key, phone):
    conv_id = _conversation(channel, key, phone)
    result = _send(client, auth, conv_id, "nota.webm", AUDIO, "audio/webm")
    assert result.status_code == 501
    assert "todavía" in result.json()["detail"]
    assert _messages(conv_id) == []


def test_reintentar_el_mismo_envio_no_duplica(client, auth):
    conv_id = _conversation("web", "web:doble")
    for _ in range(2):
        text = client.post(f"{LISTA}/{conv_id}/reply", headers=auth, json={"message": "Hola", "client_id": "abc-1"})
        assert text.status_code == 200
        assert _send(client, auth, conv_id, "a.pdf", PDF, "application/pdf", client_id="abc-2").status_code == 200
    assert len(_messages(conv_id)) == 2
