"""P071: saludo y ausencia según horario y feriados, con reloj simulado."""
from datetime import datetime, timezone

import pytest

from backend.database import SessionLocal
from backend.models import AutoReplyConfig, Conversation, Message, SiteSettings
from backend.services import autoreply, business
from backend.services.agent import process_chat_message

URL = "/api/admin/inbox/auto-messages"
BASE = {
    "greeting_enabled": False, "greeting_text": "Hola {nombre}, soy {negocio}.",
    "away_enabled": True, "away_text": "Ahora no estamos. Atendemos {horario}.",
    "open_time": "09:00", "close_time": "18:00", "weekdays": "1,2,3,4,5", "person_first": True, "pause_minutes": 60,
}


def at(monkeypatch, day: int, hour: int, month: int = 12):
    """Diciembre 2026 en la zona del negocio: el 14 es lunes, el 19 sábado."""
    local = datetime(2026, month, day, hour, tzinfo=autoreply.zone())
    monkeypatch.setattr(autoreply, "_now", lambda: local.astimezone(timezone.utc))


def say(key: str, text: str = "hola", name: str = "Marta") -> str:
    db = SessionLocal()
    try:
        return process_chat_message(db, channel="web", session_key=key, user_message=text, client_name=name)[0]
    finally:
        db.close()


def blocked(value: str) -> None:
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1) or SiteSettings(id=1)
        cfg.booking_blocked_dates = value
        db.add(cfg)
        db.commit()


@pytest.fixture(autouse=True)
def configurado(client, auth):
    assert client.put(URL, headers=auth, json=BASE).status_code == 200
    yield
    blocked("")
    with SessionLocal() as db:
        db.query(AutoReplyConfig).delete()
        db.commit()


def test_fuera_de_horario_responde_una_sola_vez(monkeypatch):
    at(monkeypatch, 14, 20)
    first = say("auto-1")
    assert first == "Ahora no estamos. Atendemos lunes, martes, miércoles, jueves, viernes de 09:00 a 18:00."
    assert say("auto-1", "¿siguen ahí?") == ""
    at(monkeypatch, 15, 8)  # misma noche, antes de abrir
    assert say("auto-1", "buenos días") == ""
    at(monkeypatch, 15, 19)  # ya abrió y volvió a cerrar
    assert say("auto-1", "otra vez") == first

    with SessionLocal() as db:
        conv = db.query(Conversation).filter(Conversation.session_key == "auto-1").one()
        autos = db.query(Message).filter(Message.conversation_id == conv.id, Message.sender == "auto").all()
        assert len(autos) == 2 and all(m.author == "Automático" and m.role == "assistant" for m in autos)


def test_en_horario_no_responde(monkeypatch):
    at(monkeypatch, 14, 10)
    assert say("auto-2") == ""


@pytest.mark.parametrize("day, feriado", [(19, ""), (14, "2026-12-14")])
def test_fin_de_semana_y_feriado_son_ausencia(monkeypatch, day, feriado):
    blocked(feriado)
    at(monkeypatch, day, 11)
    assert say(f"auto-dia-{day}").startswith("Ahora no estamos")


def test_no_choca_con_la_ia(monkeypatch, client, auth):
    client.put(URL, headers=auth, json={**BASE, "person_first": False})
    monkeypatch.setattr("backend.services.agent._generate_with_failover", lambda *a, **k: "Respuesta de la IA")
    at(monkeypatch, 14, 23)
    assert say("auto-3", "quiero informacion") == "Respuesta de la IA"


def test_saludo_al_primer_contacto_y_no_cada_vez(monkeypatch, client, auth):
    client.put(URL, headers=auth, json={**BASE, "greeting_enabled": True, "away_enabled": False})
    at(monkeypatch, 14, 10)
    assert say("auto-4") == f"Hola Marta, soy {business.profile().name}."
    assert say("auto-4", "una pregunta") == ""


def test_apagado_no_envia_nada(monkeypatch, client, auth):
    client.put(URL, headers=auth, json={**BASE, "away_enabled": False})
    at(monkeypatch, 14, 23)
    assert say("auto-5") == ""


@pytest.mark.parametrize("cambio", [
    {"open_time": "18:00", "close_time": "09:00"}, {"open_time": "9"}, {"weekdays": ""}, {"weekdays": "8"},
    {"away_text": " "},
])
def test_rechaza_datos_invalidos(client, auth, cambio):
    assert client.put(URL, headers=auth, json={**BASE, **cambio}).status_code == 422


def test_se_lee_lo_guardado_y_pide_permiso(client, auth):
    assert client.get(URL, headers=auth).json() == BASE
    assert client.get(URL).status_code == 401
    assert client.put(URL, json=BASE).status_code == 401
