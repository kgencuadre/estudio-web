"""Modelo de mensajes: tipo, estado, respuesta a, autor e id externo sin repetir."""
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from backend.database import SessionLocal
from backend.migrations import apply_migrations
from backend.models import Conversation, Message
from backend.services import inbox


@pytest.fixture
def db(client):
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def conv(db):
    conversation = Conversation(channel="whatsapp", session_key="wa:sim:1")
    db.add(conversation)
    db.commit()
    return conversation


@pytest.mark.parametrize("kind", inbox.KINDS)
def test_cada_tipo_se_guarda_y_sale_en_la_bandeja(client, auth, db, conv, kind):
    meta = {"ubicacion": {"lat": -33.4, "lng": -70.6}, "contacto": {"name": "Ana", "phone": "+100"}}.get(kind, {})

    inbox.add_message(db, conv.id, role="user", content="dato", kind=kind, meta=meta)
    db.commit()

    out = client.get("/api/admin/conversations", headers=auth).json()[0]["messages"][0]
    assert (out["kind"], out["meta"]) == (kind, meta)


@pytest.mark.parametrize("status", inbox.STATUSES)
def test_cada_estado_se_guarda(db, conv, status):
    message = inbox.add_message(db, conv.id, role="assistant", content="hola", status=status)
    db.commit()

    assert message.status == status


@pytest.mark.parametrize("fields, sender", [
    ({"role": "user"}, "cliente"),
    ({"role": "assistant"}, "ia"),
    ({"role": "assistant", "author": "Camila"}, "persona"),
    ({"role": "assistant", "sender": "celular"}, "celular"),
])
def test_cada_autor(db, conv, fields, sender):
    message = inbox.add_message(db, conv.id, content="hola", **fields)
    db.commit()

    assert message.sender == sender


@pytest.mark.parametrize("mime, kind", [
    ("", "texto"), ("image/webp", "imagen"), ("video/mp4", "video"),
    ("audio/ogg", "audio"), ("application/pdf", "documento"),
])
def test_tipo_segun_el_adjunto(db, conv, mime, kind):
    db.add(Message(conversation_id=conv.id, role="user", content="", attachment_type=mime))
    db.commit()

    assert db.query(Message).one().kind == kind


@pytest.mark.parametrize("fields", [{"kind": "sticker"}, {"status": "perdido"}, {"sender": "nadie"}])
def test_valores_desconocidos_se_rechazan(db, conv, fields):
    with pytest.raises(ValueError):
        inbox.add_message(db, conv.id, role="user", content="x", **fields)


def test_responder_a_un_mensaje_del_mismo_chat(db, conv):
    first = inbox.add_message(db, conv.id, role="user", content="¿precio?")

    answer = inbox.add_message(db, conv.id, role="assistant", content="10", reply_to_id=first.id)

    assert answer.reply_to_id == first.id


def test_no_se_responde_a_un_mensaje_de_otro_chat(db, conv):
    other = Conversation(channel="web", session_key="web:otra")
    db.add(other)
    db.commit()
    foreign = inbox.add_message(db, other.id, role="user", content="hola")

    with pytest.raises(ValueError):
        inbox.add_message(db, conv.id, role="assistant", content="no", reply_to_id=foreign.id)


def test_un_id_externo_no_se_repite(db, conv):
    first = inbox.add_message(db, conv.id, role="user", content="uno", external_id="wamid.1")
    again = inbox.add_message(db, conv.id, role="user", content="uno", external_id="wamid.1")

    assert again.id == first.id
    db.add(Message(conversation_id=conv.id, role="user", content="dos", external_id="wamid.1"))
    with pytest.raises(IntegrityError):
        db.commit()


def test_sin_id_externo_se_pueden_guardar_varios(db, conv):
    inbox.add_message(db, conv.id, role="user", content="a")
    inbox.add_message(db, conv.id, role="user", content="b")
    db.commit()

    assert db.query(Message).count() == 2


OLD_MESSAGES = (
    "CREATE TABLE conversations (id INTEGER PRIMARY KEY, channel VARCHAR, session_key VARCHAR UNIQUE NOT NULL,"
    " phone VARCHAR, created_at TIMESTAMP, updated_at TIMESTAMP)",
    "CREATE TABLE messages (id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL, role VARCHAR NOT NULL,"
    " content TEXT NOT NULL, external_id VARCHAR(120) DEFAULT '', attachment_url VARCHAR DEFAULT '',"
    " attachment_type VARCHAR DEFAULT '', author VARCHAR DEFAULT '', created_at TIMESTAMP)",
    "INSERT INTO conversations (id, channel, session_key) VALUES (1, 'web', 'web:vieja')",
    "INSERT INTO messages (id, conversation_id, role, content, external_id) VALUES (1, 1, 'user', 'hola', 'x')",
    "INSERT INTO messages (id, conversation_id, role, content, external_id) VALUES (2, 1, 'user', 'hola', 'x')",
    "INSERT INTO messages (id, conversation_id, role, content) VALUES (3, 1, 'assistant', 'buenas')",
    "INSERT INTO messages (id, conversation_id, role, content, author) VALUES (4, 1, 'assistant', 'sí', 'Camila')",
    "INSERT INTO messages (id, conversation_id, role, content, attachment_type) VALUES (5, 1, 'user', '', 'image/webp')",
)


def test_migrar_no_pierde_conversaciones_ni_mensajes(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vieja.db'}")
    with engine.begin() as conn:
        for statement in OLD_MESSAGES:
            conn.execute(text(statement))

    apply_migrations(engine)

    with engine.connect() as conn:
        rows = conn.execute(text(
            "SELECT content, external_id, kind, status, sender FROM messages ORDER BY id"
        )).all()
        assert conn.execute(text("SELECT COUNT(*) FROM conversations")).scalar() == 1
    assert rows == [
        ("hola", "x", "texto", "entregado", "cliente"),
        ("hola", "", "texto", "entregado", "cliente"),
        ("buenas", "", "texto", "enviado", "ia"),
        ("sí", "", "texto", "enviado", "persona"),
        ("", "", "imagen", "entregado", "cliente"),
    ]
