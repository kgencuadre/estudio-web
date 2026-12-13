import json
from sqlalchemy.orm import Session

from backend.models import MessageContentSettings

DEFAULT_EMAIL_TEMPLATES = {
    "appointment_confirmation": {
        "label": "Confirmación de cita",
        "subject": "Confirmación de tu sesión — {package_name}",
        "body": "Hola {name},\n\nTu sesión de {package_name} quedó agendada para el {date} a las {time}.\nDuración: {duration} minutos.\n\n{policies}\n\nUn abrazo,\n{studio_name}",
    },
    "appointment_pending": {
        "label": "Cita pendiente",
        "subject": "Recibimos tu solicitud de sesión — {studio_name}",
        "body": "Hola {name},\n\nRecibimos tu solicitud para el {date} a las {time}. La cita está pendiente de confirmación. El equipo te avisará cuando quede confirmada.\n\n{studio_name}",
    },
    "appointment_confirmed": {
        "label": "Cita confirmada",
        "subject": "Tu sesión está confirmada — {studio_name}",
        "body": "Hola {name},\n\nTu sesión de {package_name} está confirmada para el {date} a las {time}.\nDuración: {duration} minutos.\n\n{policies}\n\nUn abrazo,\n{studio_name}",
    },
    "appointment_completed": {
        "label": "Cita completada",
        "subject": "Gracias por tu sesión — {studio_name}",
        "body": "Hola {name},\n\nGracias por compartir tu sesión de {package_name} con nosotros. Si tienes alguna consulta sobre la selección o entrega de tus fotos, aquí estamos para ayudarte.\n\n{studio_name}",
    },
    "appointment_cancelled": {
        "label": "Cita cancelada",
        "subject": "Actualización de tu cita — {studio_name}",
        "body": "Hola {name},\n\nTe confirmamos que tu cita del {date} a las {time} fue cancelada. Si deseas buscar otra fecha, responde este correo y te ayudamos.\n\n{studio_name}",
    },
    "appointment_updated": {
        "label": "Datos de cita actualizados",
        "subject": "Actualización de tu sesión — {studio_name}",
        "body": "Hola {name},\n\nActualizamos los datos de tu sesión. Fecha: {date}; hora: {time}; duración: {duration} minutos.\n\nSi necesitas revisar otro detalle, responde este correo.\n\n{studio_name}",
    },
    "gallery_link": {
        "label": "Enlace de galería",
        "subject": "Tus fotos están listas — {studio_name}",
        "body": "Hola {first_name},\n\nTu galería privada ya está lista. Puedes ver y descargar tus fotos aquí:\n\n{gallery_url}\n{gallery_pin}\n\n{policies}\n\nUn abrazo,\n{studio_name}",
    },
    "followup": {
        "label": "Seguimiento",
        "subject": "Seguimiento de tu sesión — {studio_name}",
        "body": "Hola {first_name},\n\nTe escribimos para saber si tienes alguna consulta sobre tu sesión o si quieres dejar una fecha reservada.\n\nSaludos,\n{studio_name}",
    },
    "policies": {
        "label": "Políticas de servicio",
        "subject": "Información importante para tu sesión — {studio_name}",
        "body": "Hola {first_name},\n\nTe compartimos la información importante para tu sesión:\n\n{policies}\n\nQuedamos atentos a cualquier consulta.\n{studio_name}",
    },
}

DEFAULT_AI_FALLBACKS = {
    "booking": "Hola 😊 Qué bueno que quieras hacer una sesión en {studio_name}. Para qué fecha la tienes pensada? Así reviso la agenda y te cuento las opciones.",
    "gallery": "Si ya tuviste tu sesión con nosotros, podemos ayudarte a encontrar tu galería privada. Dime tu nombre o teléfono y el equipo revisará el enlace.",
    "general": "Hola, bienvenido/a a {studio_name} 📸 Cuéntame qué tipo de sesión te interesa y para qué fecha, y te ayudo con los detalles.",
}


def get_or_create_message_content_settings(db: Session) -> MessageContentSettings:
    row = db.query(MessageContentSettings).filter(MessageContentSettings.id == 1).first()
    if not row:
        row = MessageContentSettings(
            id=1,
            email_templates_json=json.dumps(DEFAULT_EMAIL_TEMPLATES, ensure_ascii=False),
            ai_guidance="",
            ai_fallback_json=json.dumps(DEFAULT_AI_FALLBACKS, ensure_ascii=False),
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
        "email_templates": {**DEFAULT_EMAIL_TEMPLATES, **templates},
        "ai_guidance": row.ai_guidance or "",
        "ai_fallback": {**DEFAULT_AI_FALLBACKS, **fallbacks},
        "appointment_email_enabled": bool(row.appointment_email_enabled),
    }


def render_message_template(template: str, context: dict) -> str:
    values = {
        "name": context.get("name") or "Cliente",
        "first_name": str(context.get("name") or "hola").split()[0],
        "studio_name": context.get("studio_name") or "KG.Encuadre",
        "package_name": context.get("package_name") or "Sesión fotográfica",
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
