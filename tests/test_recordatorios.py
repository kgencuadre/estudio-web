"""P099: recordatorios antes de la cita y por saldo pendiente (reloj simulado, sin duplicados)."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from backend.database import SessionLocal
from backend.models import Appointment, Client, Conversation, Message
from backend.services.agent import process_chat_message


def _seed_reminder_data(db, *, appt_dt: datetime):
    client_row = Client(
        name="Sofía Rojas",
        phone="+56944445555",
        email="sofia@example.com",
        total_amount=80000,
        amount_paid=30000,
    )
    db.add(client_row)
    db.flush()

    conv = Conversation(
        channel="whatsapp",
        session_key="wa:56944445555",
        phone="+56944445555",
        contact_name="Sofía Rojas",
        client_id=client_row.id,
    )
    db.add(conv)

    appt = Appointment(
        title="Sesión Retrato",
        client_id=client_row.id,
        client_name="Sofía Rojas",
        phone="+56944445555",
        package_name="Retrato",
        date=appt_dt.strftime("%Y-%m-%d"),
        time=appt_dt.strftime("%H:%M"),
        duration_minutes=60,
        status="pendiente",
    )
    db.add(appt)
    db.commit()
    db.refresh(conv)
    db.refresh(appt)
    return client_row, conv, appt


def test_recordatorios_apagados_y_reloj_simulado_una_sola_vez(client, auth, monkeypatch):
    monkeypatch.setattr("backend.services.reminders.deliver_notice", lambda db, conv, text: (True, ""))
    from backend.services import reminders

    tz = ZoneInfo("America/Santiago")
    appt_dt = datetime(2026, 12, 20, 15, 0, tzinfo=tz)
    sim_now = appt_dt - timedelta(hours=12)

    with SessionLocal() as db:
        _, conv, appt = _seed_reminder_data(db, appt_dt=appt_dt)
        conv_id, appt_id = conv.id, appt.id

        # Apagados por defecto: no envía nada
        res_off = reminders.run_due_reminders(db, now=sim_now)
        assert res_off["appointments_sent"] == 0
        assert res_off["balance_sent"] == 0

    # Encender ambos recordatorios vía API
    upd = client.put(
        "/api/admin/reminders/config",
        json={"appointment_enabled": True, "hours_before": 24, "balance_enabled": True},
        headers=auth,
    )
    assert upd.status_code == 200, upd.text

    with SessionLocal() as db:
        # Primera ejecución con reloj simulado: envía 1 de cita y 1 de saldo
        res1 = reminders.run_due_reminders(db, now=sim_now)
        assert res1["appointments_sent"] == 1
        assert res1["balance_sent"] == 1

        msgs = db.query(Message).filter(Message.conversation_id == conv_id).all()
        assert len(msgs) == 2
        assert any("confirmar" in m.content.lower() and "reprogramar" in m.content.lower() for m in msgs)
        assert any("$50.000" in m.content for m in msgs)

        # Segunda ejecución con el mismo reloj (o más tarde): NO duplica
        res2 = reminders.run_due_reminders(db, now=sim_now + timedelta(hours=1))
        assert res2["appointments_sent"] == 0
        assert res2["balance_sent"] == 0

        # Respuesta del cliente "CONFIRMAR" confirma la cita
        reply, _ = process_chat_message(
            db,
            channel="whatsapp",
            session_key="wa:56944445555",
            user_message="CONFIRMAR",
            phone="+56944445555",
        )
        assert "confirmada" in reply.lower()
        appt_db = db.get(Appointment, appt_id)
        assert appt_db.status == "confirmada"


def test_recordatorio_que_no_sale_no_se_anota_como_enviado(monkeypatch):
    from backend.services import reminders

    monkeypatch.setattr(reminders, "deliver_notice", lambda db, conv, text: (False, "sin credenciales"))
    with SessionLocal() as db:
        conv = Conversation(channel="whatsapp", session_key="wa:56900000001", phone="+56900000001")
        db.add(conv)
        db.commit()
        assert reminders._send_once(db, conv, "reminder:test:1", "hola") is False
        assert db.query(Message).filter(Message.conversation_id == conv.id).count() == 0
