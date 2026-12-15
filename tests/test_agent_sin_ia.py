"""P095: respuestas útiles sin clave de IA (precio, horario, ubicación y reservar)."""
from backend.database import SessionLocal
from backend.models import AutoReplyConfig, Package, SiteSettings
from backend.services.agent import _fallback_reply, process_chat_message


def _seed_business(db):
    site = db.get(SiteSettings, 1)
    if not site:
        site = SiteSettings(id=1)
        db.add(site)
    site.studio_name = "Estudio Prueba"
    site.address = "Av. Providencia 1234, Of. 501"
    site.location_text = "A pasos del Metro Manuel Montt"
    site.booking_times = "10:00, 12:00, 16:00"

    auto = db.get(AutoReplyConfig, 1)
    if not auto:
        auto = AutoReplyConfig(id=1)
        db.add(auto)
    auto.open_time = "09:30"
    auto.close_time = "18:30"
    auto.weekdays = "1,2,3,4,5"

    if not db.query(Package).filter(Package.name == "Sesión Retrato").first():
        db.add_all([
            Package(
                name="Sesión Retrato",
                category="Retrato",
                price=45000,
                duration_minutes=60,
                description="Sesión individual en estudio",
                deliverables="10 fotos editadas",
                is_active=True,
            ),
            Package(
                name="Pack Familiar",
                category="Familia",
                price=85000,
                duration_minutes=90,
                description="Hasta 5 personas",
                deliverables="20 fotos editadas",
                is_active=True,
            ),
        ])
    db.commit()


CASOS_30 = [
    # Precio (8)
    ("¿Cuánto sale una sesión?", "precio"),
    ("Hola, me pasas los precios de los paquetes", "precio"),
    ("¿Qué valor tiene la Sesión Retrato?", "precio"),
    ("¿Cuánto cuesta el pack familiar?", "precio"),
    ("Quisiera saber las tarifas", "precio"),
    ("¿Tienen lista de precios o catálogo?", "precio"),
    ("¿Cuál es el costo del servicio?", "precio"),
    ("Necesito un presupuesto, ¿qué planes tienen?", "precio"),
    # Horario (7)
    ("¿Cuál es su horario de atención?", "horario"),
    ("¿A qué hora abren?", "horario"),
    ("¿Hasta qué hora trabajan hoy?", "horario"),
    ("¿Atienden los sábados?", "horario"),
    ("¿Qué días están abiertos?", "horario"),
    ("Me dices los horarios disponibles", "horario"),
    ("¿Tienen atención el domingo?", "horario"),
    # Ubicación (7)
    ("¿Dónde están ubicados?", "ubicacion"),
    ("¿Cuál es la dirección del estudio?", "ubicacion"),
    ("¿Cómo llego al local?", "ubicacion"),
    ("¿En qué sector o calle quedan?", "ubicacion"),
    ("Me envías la ubicación por favor", "ubicacion"),
    ("¿Dónde queda Estudio Prueba?", "ubicacion"),
    ("¿Atienden presencial? ¿En qué dirección?", "ubicacion"),
    # Reservar (8)
    ("Quiero reservar una sesión", "reservar"),
    ("Necesito agendar una cita", "reservar"),
    ("Quiero pedir hora para fotos", "reservar"),
    ("¿Cómo puedo apartar un cupo?", "reservar"),
    ("Me gustaría sacar turno", "reservar"),
    ("Quiero agendar para el próximo viernes", "reservar"),
    ("Deseo hacer una reserva", "reservar"),
    ("¿Podemos agendar?", "reservar"),
]


def _matches_intent(reply: str, intent: str) -> bool:
    low = reply.lower()
    if intent == "precio":
        return "$45.000" in reply or "$85.000" in reply
    if intent == "horario":
        return "09:30" in reply and "18:30" in reply
    if intent == "ubicacion":
        return "providencia 1234" in low or "manuel montt" in low
    if intent == "reservar":
        return "reserv" in low or "fecha" in low or "agenda" in low
    return False


def test_30_frases_sin_clave_ia(client):
    with SessionLocal() as db:
        _seed_business(db)
        aciertos = []
        fallos = []
        for frase, intent in CASOS_30:
            reply = _fallback_reply(frase, db)
            if _matches_intent(reply, intent):
                aciertos.append(frase)
            else:
                fallos.append((frase, intent, reply))

        assert len(aciertos) >= 27, f"Solo {len(aciertos)}/30 aciertos. Fallos: {fallos}"


def test_process_chat_sin_clave_responde_util_y_no_inventa(client, monkeypatch):
    with SessionLocal() as db:
        _seed_business(db)
        monkeypatch.setattr("backend.services.agent._generate_with_failover", lambda *a, **kw: "")

        reply_precio, used_fallback = process_chat_message(
            db, channel="web", session_key="s-precio", user_message="¿Cuánto cuesta la Sesión Retrato?"
        )
        assert used_fallback is True
        assert "$45.000" in reply_precio
        assert "Sesión Retrato" in reply_precio

        reply_ubic, _ = process_chat_message(
            db, channel="web", session_key="s-ubic", user_message="¿Cuál es la dirección?"
        )
        assert "Av. Providencia 1234, Of. 501" in reply_ubic

        reply_hora, _ = process_chat_message(
            db, channel="web", session_key="s-hora", user_message="¿Cuál es el horario?"
        )
        assert "09:30" in reply_hora and "18:30" in reply_hora
