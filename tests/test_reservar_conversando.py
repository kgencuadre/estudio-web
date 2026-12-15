"""P097: reservar conversando — horas libres reales, crear, cambiar y cancelar citas."""
from datetime import timedelta

from backend.database import SessionLocal
from backend.models import Appointment, Client, Conversation, SiteSettings
from backend.services.agent_tools import build_tools
from backend.validators import studio_today


def _setup_agenda(db):
    site = db.get(SiteSettings, 1)
    if not site:
        site = SiteSettings(id=1)
        db.add(site)
    site.booking_times = "10:00, 11:00, 12:00, 16:00"
    site.booking_weekdays = "1,2,3,4,5,6,7"
    site.booking_blocked_dates = ""

    client_row = Client(name="Ana Pérez", phone="+56911112222", email="ana@example.com")
    db.add(client_row)
    db.flush()

    conv = Conversation(
        channel="whatsapp",
        session_key="wa:56911112222",
        phone="+56911112222",
        contact_name="Ana Pérez",
        client_id=client_row.id,
    )
    db.add(conv)

    target_day = (studio_today() + timedelta(days=3)).isoformat()
    # Hora 11:00 ya ocupada por otro cliente
    busy = Appointment(
        title="Otra sesión",
        client_name="Carlos",
        phone="+56999998888",
        date=target_day,
        time="11:00",
        duration_minutes=60,
        status="confirmada",
    )
    db.add(busy)
    db.commit()
    db.refresh(conv)
    return conv, target_day


def test_conversacion_completa_reserva_cambio_y_cancelacion(client):
    with SessionLocal() as db:
        conv, target_day = _setup_agenda(db)
        tools = {fn.__name__: fn for fn in build_tools(db, conv)}
        consultar = tools["consultar_agenda"]
        agendar = tools["agendar_o_editar_cita"]

        # 1. Consultar horas libres: ofrece las reales y NUNCA la ocupada (11:00)
        res_libre = consultar(fecha=target_day)
        assert "Horas libres" in res_libre
        assert "10:00" in res_libre
        assert "12:00" in res_libre
        assert "16:00" in res_libre
        assert "11:00" not in res_libre

        # 2. Intentar reservar una hora ocupada falla
        res_ocupada = agendar(
            titulo="Sesión Ana",
            fecha=target_day,
            hora="11:00",
            nombre_cliente="Ana Pérez",
            servicio="Retrato",
        )
        assert "ocupad" in res_ocupada.lower() or "disponible" in res_ocupada.lower()

        # 3. Crear cita en hora libre (10:00)
        res_crear = agendar(
            titulo="Sesión Ana",
            fecha=target_day,
            hora="10:00",
            nombre_cliente="Ana Pérez",
            servicio="Retrato",
        )
        assert "10:00" in res_crear
        appt = db.query(Appointment).filter(Appointment.client_id == conv.client_id).one()
        assert appt.date == target_day and appt.time == "10:00"

        # Ahora 10:00 ya NO se ofrece como libre
        res_despues = consultar(fecha=target_day)
        assert "10:00" not in res_despues.split("Citas de este contacto")[0]
        assert f"ID {appt.id}" in res_despues

        # 4. Cambiar la cita a las 12:00
        res_mover = agendar(
            titulo="Sesión Ana",
            fecha=target_day,
            hora="12:00",
            cita_id=appt.id,
        )
        assert "movida" in res_mover.lower()
        db.refresh(appt)
        assert appt.time == "12:00"

        # 5. Cancelar la cita y verificar que 12:00 vuelve a quedar libre
        res_cancelar = agendar(
            titulo="Sesión Ana",
            fecha=target_day,
            estado="cancelada",
            cita_id=appt.id,
        )
        assert "cancelada" in res_cancelar.lower()
        db.refresh(appt)
        assert appt.status == "cancelada"
        assert "12:00" in consultar(fecha=target_day)
