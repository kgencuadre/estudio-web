"""Herramientas que el chatbot público puede usar, con permisos mínimos.

Quien escribe al bot no está autenticado. La única identidad comprobable es el
número de WhatsApp (llega firmado por Meta); lo que se escribe en la web o el
texto que propone el modelo puede ser inventado.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.services import availability, business, modules
from backend.models import Appointment, Client, Conversation, Package
from backend.services import push_notifications
from backend.services.agenda import find_appointment_conflict
from backend.services.automations import execute_trigger

PHONE_MATCH_DIGITS = 8
MAX_NAME = 80
MAX_NOTES = 500
AGENDA_PREVIEW = 20
# Topes para que el chat no llene la agenda con solicitudes sin confirmar.
MAX_PENDING_PER_CONTACT = 2
MAX_UNVERIFIED_PER_DAY = 8
MIN_DURATION = 5
MAX_DURATION = 1440
NOT_REGISTERED = (
    "No puedo anotar la cita porque ese nombre aún no está registrado como cliente. "
    "Pide los datos y di que el equipo lo registrará primero."
)


def _digits(phone: str) -> str:
    return "".join(ch for ch in phone or "" if ch.isdigit())


def verified_phone(conv: Conversation) -> str:
    """Número comprobado del contacto, o "" si el canal no permite comprobarlo."""
    if conv.channel == "whatsapp" and conv.session_key.startswith("wa:"):
        return _digits(conv.session_key.removeprefix("wa:"))
    return ""


def _owns(appt: Appointment, phone: str) -> bool:
    other = _digits(appt.phone)
    if len(phone) < PHONE_MATCH_DIGITS or len(other) < PHONE_MATCH_DIGITS:
        return False
    return other[-PHONE_MATCH_DIGITS:] == phone[-PHONE_MATCH_DIGITS:]


def _slot_error(fecha: str, hora: str) -> str:
    try:
        when = datetime.strptime(f"{fecha} {hora}", "%Y-%m-%d %H:%M")
    except ValueError:
        return "Fecha u hora no válidas. Usa AAAA-MM-DD y HH:MM."
    if when.date() < business.today():
        return "Esa fecha ya pasó. Pide otra."
    return ""


def _busy(fecha: str, hora: str) -> str:
    return f"Horario ocupado el {fecha} a las {hora}. Ofrece otro horario."


def _limit_error(db: Session, verified: str, typed_phone: str) -> str:
    """Motivo para no aceptar otra solicitud, o "" si todavía cabe."""
    pending = db.query(Appointment).filter(
        Appointment.created_by == "bot",
        Appointment.status == "pendiente",
        Appointment.date >= business.today().isoformat(),
    )
    contact = verified or _digits(typed_phone)
    if sum(_owns(a, contact) for a in pending.all()) >= MAX_PENDING_PER_CONTACT:
        return "Este contacto ya tiene solicitudes por confirmar. Di que el equipo las revisará antes de anotar otra."
    # El número escrito en la web puede ser inventado: además hay un tope diario.
    since = datetime.now(timezone.utc) - timedelta(days=1)
    if not verified and pending.filter(Appointment.created_at >= since).count() >= MAX_UNVERIFIED_PER_DAY:
        return "Por ahora no se pueden anotar más solicitudes desde este chat. Ofrece el formulario de reservas."
    return ""


def _registered_client(db: Session, name: str) -> Client | None:
    """Coincidencia exacta (sin comodines) con un cliente ya registrado."""
    wanted = name.strip().lower()
    if not wanted:
        return None
    return db.query(Client).filter(func.lower(Client.name) == wanted).first()


def _push_appointment(db: Session, name: str, date: str, time: str) -> None:
    push_notifications.notify_safely(
        push_notifications.notify_admins, db, title=f"Cita por confirmar · {name}",
        body=f"{date} a las {time}", url="/admin?tab=agenda",
    )


def _notify(db: Session, trigger: str, appt: Appointment, verified: str, previous: str = "") -> None:
    """Avisa a las automatizaciones marcando que la petición viene del chat público."""
    execute_trigger(db, trigger, {
        "source": "chat",
        "verified_phone": verified,
        "appointment_id": appt.id,
        "client_id": appt.client_id,
        "name": appt.client_name,
        "phone": appt.phone,
        "package_name": appt.package_name,
        "date": appt.date,
        "time": appt.time,
        "duration": appt.duration_minutes,
        "duration_minutes": appt.duration_minutes,
        "notes": appt.notes,
        "status": appt.status,
        "previous_status": previous,
    })


def build_tools(db: Session, conv: Conversation) -> list:
    def consultar_agenda(fecha: str = "", duracion_minutos: int = 60) -> str:
        """Consulta las horas libres reales de una fecha (YYYY-MM-DD) o los próximos días."""
        day = fecha.strip()
        duration = duracion_minutos or 60
        phone = verified_phone(conv)
        lines: list[str] = []

        if day:
            free = availability.free_times_for_date(db, day, duration_minutes=duration)
            if free:
                lines.append(f"Horas libres para {day}: {', '.join(free)}")
            else:
                lines.append(f"No hay horas libres para {day}.")
            own_query = db.query(Appointment).filter(
                Appointment.date == day, Appointment.status != "cancelada"
            )
        else:
            upcoming = availability.available_days(db, days_ahead=14)[:5]
            if upcoming:
                lines.append("Próximas horas libres:")
                lines.extend(f"- {d['date']}: {', '.join(d['times'])}" for d in upcoming)
            else:
                lines.append("No hay horas libres en los próximos 14 días.")
            own_query = db.query(Appointment).filter(
                Appointment.date >= business.today().isoformat(), Appointment.status != "cancelada"
            )

        own = [a for a in own_query.order_by(Appointment.date.asc(), Appointment.time.asc()).all() if _owns(a, phone)]
        if own:
            lines.append("Citas de este contacto (las únicas que puedes modificar o cancelar):")
            lines.extend(f"- ID {a.id}: {a.date} {a.time} ({a.status})" for a in own[:AGENDA_PREVIEW])
        return "\n".join(lines)

    def agendar_o_editar_cita(
        titulo: str,
        fecha: str,
        hora: str = "10:00",
        nombre_cliente: str = "",
        telefono: str = "",
        servicio: str = "",
        notas: str = "",
        estado: str = "",
        cita_id: int = 0,
        duracion_minutos: int = 0,
    ) -> str:
        """Solicita una cita nueva (queda pendiente) o mueve/cancela una cita propia del contacto."""
        phone = verified_phone(conv)
        if cita_id and cita_id > 0:
            appt = db.query(Appointment).filter(Appointment.id == cita_id).first()
            if not appt or not _owns(appt, phone):
                return (
                    "No puedes modificar esa cita desde este chat. "
                    "Di que el equipo revisará el cambio y le confirmará."
                )
            previous = appt.status
            duration = duracion_minutos or appt.duration_minutes or 60
            if not MIN_DURATION <= duration <= MAX_DURATION:
                return "La duración debe estar entre 5 minutos y 24 horas."
            next_date = fecha or appt.date
            next_time = hora or appt.time
            cancel = estado == "cancelada"
            if not cancel:
                error = _slot_error(next_date, next_time)
                if error:
                    return error
                if find_appointment_conflict(db, next_date, next_time, exclude_id=appt.id, duration_minutes=duration):
                    return _busy(next_date, next_time)
                appt.date = next_date
                appt.time = next_time
                appt.duration_minutes = duration
            else:
                appt.status = "cancelada"
            extra = notas.strip()[:MAX_NOTES]
            if extra:
                appt.notes = f"{appt.notes or ''}\n{extra}".strip()
            db.commit()
            _notify(db, "appointment_status_changed" if cancel else "appointment_updated", appt, phone, previous)
            action = "cancelada" if cancel else f"movida al {appt.date} a las {appt.time}"
            return f"Cita ID {appt.id} {action}."

        error = _slot_error(fecha, hora) or _limit_error(db, phone, telefono)
        if error:
            return error
        duration = duracion_minutos or 60
        if not MIN_DURATION <= duration <= MAX_DURATION:
            return "La duración debe estar entre 5 minutos y 24 horas."
        client = _registered_client(db, nombre_cliente)
        if not client:
            return NOT_REGISTERED
        if find_appointment_conflict(db, fecha, hora, duration_minutes=duration):
            return _busy(fecha, hora)
        # Solo se enlaza la ficha si el número comprobado es el del cliente.
        digits = _digits(client.phone)[-PHONE_MATCH_DIGITS:]
        is_owner = len(phone) >= PHONE_MATCH_DIGITS and len(digits) == PHONE_MATCH_DIGITS and phone.endswith(digits)
        appt = Appointment(
            title=titulo[:180],
            client_id=client.id if is_owner else None,
            client_name=nombre_cliente.strip()[:MAX_NAME],
            phone=phone or telefono[:40],
            package_name=servicio[:MAX_NAME],
            date=fecha,
            time=hora,
            duration_minutes=duration,
            status="pendiente",
            notes=notas[:MAX_NOTES],
            created_by="bot",
        )
        db.add(appt)
        db.commit()
        _push_appointment(db, appt.client_name, fecha, hora)
        _notify(db, "appointment_created", appt, phone)
        return f"Solicitud anotada para el {fecha} a las {hora}. El equipo debe confirmarla."

    def registrar_venta_cerrada(
        nombre: str,
        telefono: str,
        servicio: str,
        monto: float,
        fecha_sesion: str,
        hora_sesion: str = "10:00",
        correo: str = "",
        notas: str = "",
    ) -> str:
        """Anota una reserva que el equipo debe confirmar. El precio sale del plan, no de `monto`."""
        error = _slot_error(fecha_sesion, hora_sesion) or _limit_error(db, verified_phone(conv), telefono)
        if error:
            return error
        wanted = servicio.strip().lower()
        packages = db.query(Package).filter(Package.is_active.is_(True)).all()
        package = next((p for p in packages if p.name.lower() == wanted), None) or next(
            (p for p in packages if wanted and wanted in p.name.lower()), None
        )
        if not package:
            return "Ese plan no existe. Confirma con el contacto uno de los planes vigentes."
        if find_appointment_conflict(db, fecha_sesion, hora_sesion):
            return _busy(fecha_sesion, hora_sesion)

        phone = verified_phone(conv)
        _push_appointment(db, nombre.strip()[:MAX_NAME], fecha_sesion, hora_sesion)
        execute_trigger(
            db,
            "sale_closed",
            {
                "source": "chat",
                "verified_phone": phone,
                "conversation_id": conv.id,
                "name": nombre.strip()[:MAX_NAME],
                "phone": phone or telefono.strip()[:40],
                "email": correo.strip()[:120],
                "package_name": package.name,
                "amount": package.price,
                "date": fecha_sesion,
                "time": hora_sesion,
                "notes": notas.strip()[:MAX_NOTES],
            },
        )
        return (
            f"Reserva de {package.name} anotada para el {fecha_sesion} a las {hora_sesion}, "
            "pendiente de que el equipo la confirme junto con el pago."
        )

    # Las tres leen o anotan en la agenda: sin ese módulo el chat no tiene herramientas.
    if not modules.enabled(db)["agenda"]:
        return []
    return [consultar_agenda, agendar_o_editar_cita, registrar_venta_cerrada]


def check_coupon(db: Session, code: str, amount: float = 0.0) -> str:
    """Valida un código de cupón desde el chat sin inventar descuentos."""
    from fastapi import HTTPException
    from backend.services.coupons import validate_coupon

    try:
        coupon, discount = validate_coupon(db, code, amount)
    except HTTPException as exc:
        return exc.detail
    if coupon.discount_type == "porcentaje":
        return f"Cupón {coupon.code} válido: {coupon.discount_value:g}% de descuento."
    return f"Cupón {coupon.code} válido: descuento fijo de {discount:g}."


TOOL_SPECS = [
    {
        "name": "consultar_agenda",
        "description": "Consulta horarios ocupados para una fecha (AAAA-MM-DD) o las próximas fechas.",
        "parameters": {
            "type": "object",
            "properties": {"fecha": {"type": "string", "description": "Fecha en formato AAAA-MM-DD"}},
            "required": [],
        },
    },
    {
        "name": "agendar_o_editar_cita",
        "description": (
            "Solicita una cita (queda pendiente de confirmación) o, si se pasa cita_id > 0, mueve o cancela "
            "una cita propia del contacto."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "titulo": {"type": "string"},
                "fecha": {"type": "string"},
                "hora": {"type": "string"},
                "nombre_cliente": {"type": "string"},
                "telefono": {"type": "string"},
                "servicio": {"type": "string"},
                "notas": {"type": "string"},
                "estado": {"type": "string", "description": "Solo 'cancelada' para cancelar"},
                "cita_id": {"type": "integer"},
                "duracion_minutos": {"type": "integer"},
            },
            "required": ["titulo", "fecha"],
        },
    },
    {
        "name": "registrar_venta_cerrada",
        "description": "Anota la reserva cuando el cliente la confirma. Queda pendiente hasta que el equipo la revise.",
        "parameters": {
            "type": "object",
            "properties": {
                "nombre": {"type": "string"},
                "telefono": {"type": "string"},
                "servicio": {"type": "string"},
                "monto": {"type": "number"},
                "fecha_sesion": {"type": "string"},
                "hora_sesion": {"type": "string"},
                "correo": {"type": "string"},
                "notas": {"type": "string"},
            },
            "required": ["nombre", "telefono", "servicio", "monto", "fecha_sesion"],
        },
    },
]
