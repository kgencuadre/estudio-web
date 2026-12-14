import json
from sqlalchemy.orm import Session

from backend.models import MessageContentSettings
from backend.services import business, terms

_EMAILS = {
    "appointment_confirmation": (
        "Confirmación de cita",
        "Confirmación de tu {cita} — {package_name}",
        "Hola {name},\n\nTu {cita} de {package_name} quedó {agendado|agendada:cita} para el {date} a las {time}.\nDuración: {duration} minutos.\n\n{policies}\n\nUn abrazo,\n{studio_name}",
    ),
    "appointment_pending": (
        "Cita pendiente",
        "Recibimos tu solicitud de {cita} — {studio_name}",
        "Hola {name},\n\nRecibimos tu solicitud para el {date} a las {time}. La cita está pendiente de confirmación. El equipo te avisará cuando quede confirmada.\n\n{studio_name}",
    ),
    "appointment_confirmed": (
        "Cita confirmada",
        "Tu {cita} está {confirmado|confirmada:cita} — {studio_name}",
        "Hola {name},\n\nTu {cita} de {package_name} está {confirmado|confirmada:cita} para el {date} a las {time}.\nDuración: {duration} minutos.\n\n{policies}\n\nUn abrazo,\n{studio_name}",
    ),
    "appointment_completed": (
        "Cita completada",
        "Gracias por tu {cita} — {studio_name}",
        "Hola {name},\n\nGracias por compartir tu {cita} de {package_name} con nosotros. Si tienes alguna consulta, aquí estamos para ayudarte.\n\n{studio_name}",
    ),
    "appointment_cancelled": (
        "Cita cancelada",
        "Actualización de tu cita — {studio_name}",
        "Hola {name},\n\nTe confirmamos que tu cita del {date} a las {time} fue cancelada. Si deseas buscar otra fecha, responde este correo y te ayudamos.\n\n{studio_name}",
    ),
    "appointment_updated": (
        "Datos de cita actualizados",
        "Actualización de tu {cita} — {studio_name}",
        "Hola {name},\n\nActualizamos los datos de tu {cita}. Fecha: {date}; hora: {time}; duración: {duration} minutos.\n\nSi necesitas revisar otro detalle, responde este correo.\n\n{studio_name}",
    ),
    "gallery_link": (
        "Enlace de galería",
        "Tus fotos están listas — {studio_name}",
        "Hola {first_name},\n\nTu galería privada ya está lista. Puedes ver y descargar tus fotos aquí:\n\n{gallery_url}\n{gallery_pin}\n\n{policies}\n\nUn abrazo,\n{studio_name}",
    ),
    "followup": (
        "Seguimiento",
        "Seguimiento de tu {cita} — {studio_name}",
        "Hola {first_name},\n\nTe escribimos para saber si tienes alguna consulta sobre tu {cita} o si quieres dejar una fecha reservada.\n\nSaludos,\n{studio_name}",
    ),
    "policies": (
        "Políticas de servicio",
        "Información importante para tu {cita} — {studio_name}",
        "Hola {first_name},\n\nTe compartimos la información importante para tu {cita}:\n\n{policies}\n\nQuedamos atentos a cualquier consulta.\n{studio_name}",
    ),
}

def _has_galleries(rubro) -> bool:
    return rubro.modules.get("galerias", True) if rubro else True


def default_email_templates(rubro=None) -> dict:
    rubro = rubro or terms.current()
    table = rubro.words if rubro else terms.GENERIC
    emails = {key: value for key, value in _EMAILS.items() if key != "gallery_link" or _has_galleries(rubro)}
    return {
        key: {"label": label, "subject": terms.fill(subject, table), "body": terms.fill(body, table)}
        for key, (label, subject, body) in emails.items()
    }


_FALLBACKS = {
    "booking": "Hola 😊 Qué bueno que quieras reservar {un|una cita} en {studio_name}. Para qué fecha {lo|la:cita} tienes {pensado|pensada:cita}? Así reviso la agenda y te cuento las opciones.",
    "gallery": "Si ya tuviste tu {cita} con nosotros, podemos ayudarte a encontrar tu galería privada. Dime tu nombre o teléfono y el equipo revisará el enlace.",
    "general": "Hola, bienvenido/a a {studio_name} 👋 Cuéntame qué {servicio} te interesa y para qué fecha, y te ayudo con los detalles.",
}


# Sin galerías, quien pregunta por lo suyo pasa al equipo.
_DELIVERY_FALLBACK = "Dime tu nombre o teléfono y el equipo revisará {el|la entrega} contigo."


def default_ai_fallbacks(rubro=None) -> dict:
    rubro = rubro or terms.current()
    table = rubro.words if rubro else terms.GENERIC
    texts = _FALLBACKS if _has_galleries(rubro) else {**_FALLBACKS, "gallery": _DELIVERY_FALLBACK}
    return {key: terms.fill(text, table) for key, text in texts.items()}


def get_or_create_message_content_settings(db: Session) -> MessageContentSettings:
    row = db.query(MessageContentSettings).filter(MessageContentSettings.id == 1).first()
    if not row:
        row = MessageContentSettings(
            id=1,
            email_templates_json=json.dumps(default_email_templates(), ensure_ascii=False),
            ai_guidance="",
            ai_fallback_json=json.dumps(default_ai_fallbacks(), ensure_ascii=False),
            appointment_email_enabled=True,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def read_message_content_settings(db: Session) -> dict:
    row = get_or_create_message_content_settings(db)
    try:
        templates = json.loads(row.email_templates_json or "{}")
    except (TypeError, ValueError):
        templates = {}
    try:
        fallbacks = json.loads(row.ai_fallback_json or "{}")
    except (TypeError, ValueError):
        fallbacks = {}
    return {
        "email_templates": {**default_email_templates(), **templates},
        "ai_guidance": row.ai_guidance or "",
        "ai_fallback": {**default_ai_fallbacks(), **fallbacks},
        "appointment_email_enabled": bool(row.appointment_email_enabled),
    }


def render_message_template(template: str, context: dict) -> str:
    values = {
        "name": context.get("name") or "Cliente",
        "first_name": str(context.get("name") or "hola").split()[0],
        "studio_name": context.get("studio_name") or business.profile().name,
        "package_name": context.get("package_name") or terms.fill("{Cita}"),
        "date": context.get("date") or "por confirmar",
        "time": context.get("time") or "por confirmar",
        "duration": context.get("duration") or context.get("duration_minutes") or "60",
        "amount": context.get("amount") or "",
        "notes": context.get("notes") or "",
        "assigned_to": context.get("assigned_to") or "",
        "policies": context.get("policies") or "",
        "gallery_url": context.get("gallery_url") or "",
        "gallery_pin": context.get("gallery_pin") or "",
    }
    result = template
    for key, value in values.items():
        result = result.replace("{" + key + "}", str(value))
    return result
