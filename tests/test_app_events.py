"""Mensajero P028: registro de eventos de la app, en orden, con los 10 000 últimos."""
import pytest

from backend import models
from backend.database import SessionLocal
from backend.services import app_events
from tests.contract.schema_check import load, problems

ESQUEMAS = {
    "message.new": "event_message_new", "message.status": "event_message_status",
    "message.hidden": "event_message_hidden", "conversation.update": "event_conversation_update",
    "conversation.read": "event_conversation_read", "conversation.delete": "event_conversation_delete",
}


@pytest.fixture(autouse=True)
def _base(client):
    """Base limpia en cada prueba (el fixture `client` la recrea)."""


def _eventos(desde=0):
    with SessionLocal() as db:
        filas = db.query(models.AppEvent).filter(models.AppEvent.seq > desde).order_by(models.AppEvent.seq).all()
        return [app_events.as_event(f) for f in filas]


def _tipos(desde=0):
    return [e["type"] for e in _eventos(desde)]


def _ultimo():
    eventos = _eventos()
    return eventos[-1]["seq"] if eventos else 0


def _chat(**campos):
    with SessionLocal() as db:
        conv = models.Conversation(channel="web", session_key="s1", phone="1", contact_name="Ana", **campos)
        db.add(conv)
        db.commit()
        return conv.id


def _mensaje(conv_id, role="user", texto="hola", **campos):
    with SessionLocal() as db:
        msg = models.Message(conversation_id=conv_id, role=role, content=texto, **campos)
        db.add(msg)
        db.commit()
        return msg.id


def test_un_mensaje_entrante_genera_su_evento_y_el_chat_se_actualiza():
    conv_id = _chat()
    desde = _ultimo()
    _mensaje(conv_id)
    nuevos = _eventos(desde)
    assert [e["type"] for e in nuevos] == ["message.new", "conversation.update"]
    assert nuevos[0]["data"]["message"]["content"] == "hola"
    assert nuevos[1]["data"]["conversation"]["unread"] == 1
    assert [e["seq"] for e in nuevos] == sorted(e["seq"] for e in nuevos)


def test_un_chat_nuevo_se_anuncia_antes_que_su_primer_mensaje():
    desde = _ultimo()
    with SessionLocal() as db:
        conv = models.Conversation(channel="web", session_key="s9", phone="9", contact_name="Luis")
        db.add(conv)
        db.flush()
        db.add(models.Message(conversation_id=conv.id, role="user", content="hola"))
        db.commit()
    tipos = _tipos(desde)
    assert tipos == ["conversation.update", "message.new"]


def test_un_cambio_de_estado_genera_message_status():
    conv_id = _chat()
    msg_id = _mensaje(conv_id, role="assistant", status="enviado")
    desde = _ultimo()
    with SessionLocal() as db:
        db.get(models.Message, msg_id).status = "leido"
        db.commit()
    (evento,) = _eventos(desde)
    assert evento["type"] == "message.status"
    assert evento["data"] == {"conversation_id": conv_id, "message_id": msg_id, "status": "leido"}


def test_archivar_genera_conversation_update_con_el_chat_archivado():
    conv_id = _chat()
    desde = _ultimo()
    with SessionLocal() as db:
        db.get(models.Conversation, conv_id).is_archived = True
        db.commit()
    (evento,) = _eventos(desde)
    assert evento["type"] == "conversation.update"
    assert evento["data"]["conversation"]["id"] == conv_id
    assert evento["data"]["conversation"]["is_archived"] is True
    assert "messages" not in evento["data"]["conversation"]


def test_leer_genera_conversation_read_con_los_no_leidos_que_quedan():
    conv_id = _chat()
    primero = _mensaje(conv_id)
    _mensaje(conv_id, texto="otro")
    desde = _ultimo()
    with SessionLocal() as db:
        db.get(models.Conversation, conv_id).last_read_id = primero
        db.commit()
    (evento,) = _eventos(desde)
    assert evento["type"] == "conversation.read"
    assert evento["data"] == {"conversation_id": conv_id, "last_read_id": primero, "unread": 1}


def test_ocultar_un_mensaje_genera_message_hidden():
    conv_id = _chat()
    msg_id = _mensaje(conv_id)
    desde = _ultimo()
    with SessionLocal() as db:
        db.get(models.Message, msg_id).hidden = True
        db.commit()
    assert _tipos(desde) == ["message.hidden"]
    assert _eventos(desde)[0]["data"]["hidden"] is True


def test_un_mensaje_nuevo_ya_oculto_no_genera_message_new():
    conv_id = _chat()
    desde = _ultimo()
    _mensaje(conv_id, hidden=True)
    assert "message.new" not in _tipos(desde)


def test_borrar_el_chat_genera_delete_y_borra_su_historia_de_eventos():
    conv_id = _chat()
    _mensaje(conv_id, texto="dato del cliente")
    with SessionLocal() as db:
        db.delete(db.get(models.Conversation, conv_id))
        db.commit()
    eventos = _eventos()
    assert eventos[-1]["type"] == "conversation.delete"
    assert eventos[-1]["data"] == {"conversation_id": conv_id}
    assert all("dato del cliente" not in str(e["data"]) for e in eventos)


def test_si_la_transaccion_se_deshace_no_queda_ningun_evento():
    conv_id = _chat()
    desde = _ultimo()
    with SessionLocal() as db:
        db.add(models.Message(conversation_id=conv_id, role="user", content="x"))
        db.flush()
        db.rollback()
    assert _eventos(desde) == []


def test_un_solo_commit_con_varios_cambios_deja_un_evento_por_cosa_y_en_orden():
    conv_id = _chat()
    desde = _ultimo()
    with SessionLocal() as db:
        db.add(models.Message(conversation_id=conv_id, role="user", content="uno"))
        db.add(models.Message(conversation_id=conv_id, role="user", content="dos"))
        db.commit()
    tipos = _tipos(desde)
    assert tipos.count("message.new") == 2 and tipos.count("conversation.update") == 1
    contenidos = [e["data"]["message"]["content"] for e in _eventos(desde) if e["type"] == "message.new"]
    assert contenidos == ["uno", "dos"]


def test_cada_evento_cumple_su_esquema_del_contrato():
    conv_id = _chat()
    msg_id = _mensaje(conv_id, role="assistant", status="enviado")
    _mensaje(conv_id)
    with SessionLocal() as db:
        db.get(models.Message, msg_id).status = "entregado"
        db.get(models.Message, msg_id).hidden = True
        db.get(models.Conversation, conv_id).last_read_id = msg_id
        db.get(models.Conversation, conv_id).is_starred = True
        db.commit()
    vistos = set()
    for evento in _eventos():
        assert problems(evento, load(ESQUEMAS[evento["type"]])) == [], evento
        vistos.add(evento["type"])
    with SessionLocal() as db:
        db.delete(db.get(models.Conversation, conv_id))
        db.commit()
    borrado = _eventos()[-1]
    assert problems(borrado, load(ESQUEMAS[borrado["type"]])) == [], borrado
    vistos.add(borrado["type"])
    assert vistos == set(ESQUEMAS)


def test_pasar_de_10000_borra_los_viejos_y_el_seq_sigue_creciendo():
    with SessionLocal() as db:
        db.bulk_insert_mappings(models.AppEvent, [
            {"type": "conversation.delete", "conversation_id": 1, "data": {"conversation_id": 1}}
            for _ in range(app_events.KEEP_EVENTS)
        ])
        db.commit()
    antes = _ultimo()
    _mensaje(_chat())
    with SessionLocal() as db:
        total = db.query(models.AppEvent).count()
        primero = db.query(models.AppEvent.seq).order_by(models.AppEvent.seq).first()[0]
    assert total == app_events.KEEP_EVENTS
    assert primero > 1
    assert _ultimo() > antes
