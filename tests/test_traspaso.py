"""P074: la IA calla cuando contesta una persona y pide ayuda cuando no sabe."""
from datetime import timedelta

import pytest

from backend.database import SessionLocal
from backend.models import AutoReplyConfig, Conversation, Message, utcnow
from backend.services import agent

AI = "Claro, te cuento las opciones."


@pytest.fixture(autouse=True)
def modelo(monkeypatch):
    answers = [AI]
    monkeypatch.setattr(agent, "_generate_with_failover", lambda *a, **k: answers[0])
    yield answers
    with SessionLocal() as db:
        db.query(AutoReplyConfig).delete()
        db.commit()


def say(text: str = "hola", key: str = "traspaso-1") -> str:
    with SessionLocal() as db:
        return agent.process_chat_message(db, channel="web", session_key=key, user_message=text, client_name="Marta")[0]


def chat(client, auth) -> dict:
    return client.get("/api/admin/conversations", headers=auth).json()[0]


def answer(client, auth, conv_id: int, text: str = "Te atiendo yo") -> None:
    result = client.post(f"/api/admin/conversations/{conv_id}/reply", headers=auth, json={"message": text})
    assert result.status_code == 200, result.text


def later(minutes: int) -> None:
    """Como si la persona hubiera contestado hace ese rato."""
    with SessionLocal() as db:
        conv = db.query(Conversation).one()
        conv.ai_resume_at = conv.ai_resume_at - timedelta(minutes=minutes)
        db.commit()


def test_tras_una_respuesta_manual_la_ia_no_contesta_en_la_ventana(client, auth):
    assert say() == AI
    answer(client, auth, chat(client, auth)["id"])

    assert say("¿y el precio?") == ""
    seen = chat(client, auth)
    assert seen["ai_paused"] is True and seen["ai_resume_at"]

    later(59)
    assert say("¿sigues?") == ""
    later(2)
    assert say("¿hola?") == AI
    assert chat(client, auth)["ai_paused"] is False


def test_la_ventana_se_elige_y_con_cero_no_hay_pausa(client, auth):
    url = "/api/admin/inbox/auto-messages"
    current = client.get(url, headers=auth).json()
    assert current["pause_minutes"] == 60
    assert client.put(url, headers=auth, json={**current, "greeting_text": "Hola", "away_text": "Chao", "pause_minutes": 0}).status_code == 200
    say()
    answer(client, auth, chat(client, auth)["id"])
    assert say("sigo") == AI
    assert client.put(url, headers=auth, json={**current, "pause_minutes": 5000}).status_code == 422


def test_el_boton_devuelve_el_chat_a_la_ia_antes_de_tiempo(client, auth):
    say()
    conv_id = chat(client, auth)["id"]
    answer(client, auth, conv_id)
    assert client.patch(f"/api/admin/conversations/{conv_id}/toggle-ai", headers=auth).json()["ai_paused"] is False
    assert say("otra") == AI


def test_si_una_persona_contesta_mientras_la_ia_piensa_no_sale_la_respuesta(client, auth, monkeypatch):
    say()
    conv_id = chat(client, auth)["id"]

    def slow(*_args, **_kwargs):
        answer(client, auth, conv_id, "Ya lo veo yo")
        return "respuesta tardía"

    monkeypatch.setattr(agent, "_generate_with_failover", slow)
    assert say("¿y?") == ""
    with SessionLocal() as db:
        assert db.query(Message).filter(Message.content == "respuesta tardía").count() == 0


@pytest.mark.parametrize("generated", [f"No tengo ese dato, lo consulto. {agent.handoff.HELP_MARK}", ""])
def test_pide_ayuda_cuando_no_sabe_y_una_respuesta_la_apaga(client, auth, modelo, generated):
    modelo[0] = generated
    reply = say("¿hacen envíos a la luna?")
    assert reply and agent.handoff.HELP_MARK not in reply
    seen = chat(client, auth)
    assert seen["needs_help"] is True
    assert seen["messages"][-1]["sender"] == "ia"
    answer(client, auth, seen["id"])
    assert chat(client, auth)["needs_help"] is False


def test_pedir_una_persona_tambien_marca_ayuda(client, auth):
    say("quiero hablar con una persona")
    seen = chat(client, auth)
    assert (seen["ai_paused"], seen["needs_help"], seen["ai_resume_at"]) == (True, True, None)


def test_la_ia_sabe_como_pedir_ayuda(client, auth):
    with SessionLocal() as db:
        text = agent.build_system_instruction(db, agent.get_or_create_ai_config(db), "web")
    assert agent.handoff.HELP_MARK in text


def test_el_boton_dice_lo_que_quiere_aunque_la_pantalla_este_atrasada(client, auth):
    say()
    conv_id = chat(client, auth)["id"]
    answer(client, auth, conv_id)
    later(61)  # la pausa venció y la pantalla todavía muestra «Humano»
    url = f"/api/admin/conversations/{conv_id}/toggle-ai"
    assert client.patch(url, headers=auth, json={"paused": False}).json()["ai_paused"] is False
    assert say("¿sigues?") == AI


def test_pedir_ayuda_en_un_chat_silenciado_y_archivado_se_hace_notar(client, auth, modelo, monkeypatch):
    sent = []
    monkeypatch.setattr(agent.push_notifications, "notify_incoming_chat", lambda db, conv, text: sent.append(text))
    say()
    conv_id = chat(client, auth)["id"]
    with SessionLocal() as db:
        conv = db.get(Conversation, conv_id)
        conv.muted, conv.is_archived = True, True
        db.commit()
    sent.clear()
    modelo[0] = "Lo consulto. [AYUDA]"
    say("¿algo raro?")
    say("¿sigues ahí?")

    with SessionLocal() as db:
        conv = db.get(Conversation, conv_id)
        assert conv.needs_help and not conv.is_archived
    assert len(sent) == 1
