"""P070: respuestas rápidas con atajo, foto y variables."""
from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image

from backend.config import settings
from backend.database import SessionLocal
from backend.models import Client, Conversation

URL = "/api/admin/inbox/quick-replies"


def _png() -> bytes:
    out = BytesIO()
    Image.new("RGB", (20, 20), "red").save(out, "PNG")
    return out.getvalue()


def _chat(key: str, *, total: float = 0, paid: float = 0, person: bool = True) -> int:
    db = SessionLocal()
    try:
        conv = Conversation(channel="web", session_key=key, contact_name="Visita Web")
        if person:
            conv.client = Client(name="Marta Prueba", total_amount=total, amount_paid=paid)
        db.add(conv)
        db.commit()
        return conv.id
    finally:
        db.close()


def _create(client, auth, shortcut="precio", text="Hola {nombre}: son {precio}, debes {saldo}.", **extra):
    return client.post(URL, headers=auth, data={"shortcut": shortcut, "text": text}, **extra)


def _filled(client, auth, conv_id: int, shortcut="precio") -> str:
    rows = client.get(URL, headers=auth, params={"conversation_id": conv_id}).json()
    return next(r["filled"] for r in rows if r["shortcut"] == shortcut)


@pytest.fixture(autouse=True)
def limpio(client, auth):
    for row in client.get(URL, headers=auth).json():
        client.delete(f"{URL}/{row['id']}", headers=auth)


def test_rellena_con_los_datos_del_chat(client, auth):
    assert _create(client, auth).status_code == 200
    chat = _chat("rapida-1", total=40_000, paid=15_000)
    text = _filled(client, auth, chat)
    assert text.startswith("Hola Marta Prueba: son ")
    assert "40.000" in text and "25.000" in text


def test_lo_que_no_se_sabe_queda_a_la_vista(client, auth):
    _create(client, auth)
    assert _filled(client, auth, _chat("rapida-2", person=False)) == "Hola Visita Web: son {precio}, debes {saldo}."


def test_el_atajo_se_guarda_sin_barra_y_no_se_repite(client, auth):
    assert _create(client, auth, shortcut=" /Precio ").json()["shortcut"] == "precio"
    assert _create(client, auth, shortcut="precio").status_code == 409


@pytest.mark.parametrize("shortcut, text", [("", "hola"), ("dos palabras", "hola"), ("x" * 33, "hola"), ("ok", "  ")])
def test_rechaza_atajo_o_texto_invalidos(client, auth, shortcut, text):
    assert _create(client, auth, shortcut=shortcut, text=text).status_code == 422


def test_foto_se_guarda_se_cambia_y_se_borra(client, auth):
    created = _create(client, auth, files={"file": ("a.png", _png(), "image/png")}).json()
    first = Path(settings.UPLOAD_DIR) / "chat" / created["photo_url"].rsplit("/", 1)[-1]
    assert first.is_file()

    edited = client.put(f"{URL}/{created['id']}", headers=auth, data={"shortcut": "precio", "text": "nuevo"}).json()
    assert edited["text"] == "nuevo" and edited["photo_url"] == created["photo_url"]

    removed = client.put(
        f"{URL}/{created['id']}", headers=auth, data={"shortcut": "precio", "text": "nuevo", "remove_photo": "true"},
    ).json()
    assert removed["photo_url"] == "" and not first.exists()


def test_solo_fotos(client, auth):
    assert _create(client, auth, files={"file": ("a.pdf", b"%PDF-1", "application/pdf")}).status_code == 415


def test_borrar_y_no_encontrado(client, auth):
    created = _create(client, auth).json()
    assert client.delete(f"{URL}/{created['id']}", headers=auth).status_code == 200
    assert client.delete(f"{URL}/{created['id']}", headers=auth).status_code == 404
    assert client.get(URL, headers=auth, params={"conversation_id": 999_999}).status_code == 404


def test_sin_permiso(client):
    assert client.get(URL).status_code == 401
