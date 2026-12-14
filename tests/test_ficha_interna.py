"""P073: notas internas, persona a cargo, etapa de venta y seguimiento. Nada de esto sale del panel."""
from backend.database import SessionLocal
from backend.models import Conversation, ConversationCare, ConversationNote, Message
from backend.services import inbox_live
from backend.services.agent import process_chat_message

NOTE = "Ojo: pide descuento, no ofrecer más de 10%"
CARE = {"assigned_to": "Dueño", "sales_stage": "cotizado", "follow_up": "2026-12-20", "follow_up_note": "Volver a escribir"}


def chat(session: str = "ficha-1") -> int:
    with SessionLocal() as db:
        process_chat_message(db, channel="web", session_key=session, user_message="hola", client_name="Marta")
        return db.query(Conversation).filter(Conversation.session_key == session).one().id


def url(conv_id: int) -> str:
    return f"/api/admin/inbox/conversations/{conv_id}/care"


def test_la_nota_nunca_se_envia_al_cliente(client, auth, monkeypatch):
    from backend.services import delivery

    def forbidden(*_args, **_kwargs):
        raise AssertionError("una nota no se entrega")

    monkeypatch.setattr(delivery, "deliver_text", forbidden)
    conv_id = chat()
    with SessionLocal() as db:
        before = db.query(Message).count()

    saved = client.post(f"{url(conv_id)}/notes", headers=auth, json={"text": NOTE})
    assert saved.status_code == 200, saved.text
    assert [(n["text"], n["author"]) for n in saved.json()["notes"]] == [(NOTE, "Dueño")]

    with SessionLocal() as db:
        assert db.query(Message).count() == before
    assert NOTE not in client.get("/api/chat/ficha-1").text
    assert NOTE not in client.get("/api/admin/conversations", headers=auth).text

    note_id = saved.json()["notes"][0]["id"]
    assert client.delete(f"{url(conv_id)}/notes/{note_id}", headers=auth).json()["notes"] == []


def test_persona_etapa_y_recordatorio_quedan_guardados_y_salen_en_la_lista(client, auth):
    conv_id = chat()
    before = inbox_live.cursor()
    result = client.put(url(conv_id), headers=auth, json=CARE)
    assert result.status_code == 200, result.text
    assert inbox_live.cursor() != before, "las demás pantallas se enteran"
    assert client.get(url(conv_id), headers=auth).json() == {**CARE, "notes": [], "people": ["Dueño"]}
    listed = client.get("/api/admin/conversations", headers=auth).json()[0]
    assert {key: listed[key] for key in ("assigned_to", "sales_stage", "follow_up")} == {
        "assigned_to": "Dueño", "sales_stage": "cotizado", "follow_up": "2026-12-20",
    }


def test_no_admite_datos_inventados(client, auth):
    conv_id = chat()
    for wrong in ({"assigned_to": "Nadie"}, {"sales_stage": "quizás"}, {"follow_up": "mañana"}, {"follow_up": "2026-13-40"}):
        assert client.put(url(conv_id), headers=auth, json={**CARE, **wrong}).status_code == 422, wrong
    assert client.post(f"{url(conv_id)}/notes", headers=auth, json={"text": "   "}).status_code == 422
    assert client.get(url(999), headers=auth).status_code == 404
    assert client.get(url(conv_id)).status_code == 401


def test_borrar_el_chat_borra_sus_notas(client, auth):
    conv_id = chat()
    client.post(f"{url(conv_id)}/notes", headers=auth, json={"text": NOTE})
    client.put(url(conv_id), headers=auth, json=CARE)
    assert client.delete(f"/api/admin/conversations/{conv_id}", headers=auth).status_code == 200
    with SessionLocal() as db:
        assert (db.query(ConversationNote).count(), db.query(ConversationCare).count()) == (0, 0)
