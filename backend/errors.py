"""Respuestas 422 en español que dicen qué campo está mal."""
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from backend.services import terms

FIELD_LABELS = {
    "name": "Nombre",
    "price": "Precio",
    "total_amount": "Total",
    "amount_paid": "Pagado",
    "email": "Correo",
    "session_date": "Fecha de {cita}",
    "package_id": "{Servicio}",
    "package_name": "{Servicio}",
    "preferred_date": "Fecha preferida",
    "preferred_time": "Hora preferida",
    "date": "Fecha",
    "time": "Hora",
    "status": "Estado",
    "title": "Título",
    "message": "Mensaje",
    "notes": "Notas",
    "phone": "Teléfono",
    "location": "Ubicación",
    "client_name": "Cliente",
    "assigned_to": "Asignado a",
    "slug": "Enlace",
    "currency": "Moneda",
    "timezone": "Zona horaria",
    "smtp_port": "Puerto SMTP",
    "session_id": "Conversación",
    "access_pin": "PIN",
    "expires_value": "Caducidad",
    "expires_unit": "Unidad de caducidad",
    "event_date": "Fecha del evento",
}

_MESSAGES = {
    "missing": "es obligatorio",
    "float_type": "debe ser un número",
    "float_parsing": "debe ser un número",
    "int_type": "debe ser un número entero",
    "int_parsing": "debe ser un número entero",
    "finite_number": "debe ser un número",
    "string_type": "debe ser un texto",
    "greater_than_equal": "no puede ser menor que {ge}",
    "less_than_equal": "no puede ser mayor que {le}",
    "string_too_long": "admite como máximo {max_length} caracteres",
    "literal_error": "no es un valor permitido",
    "extra_forbidden": "no es un campo conocido",
    "json_invalid": "los datos enviados no se pueden leer",
}


def field_error(field: str, message: str) -> RequestValidationError:
    """Error de validación para reglas que necesitan mirar la base."""
    return RequestValidationError([{"type": "value_error", "loc": ("body", field), "msg": message}])


def _describe(error: dict) -> tuple[str, str]:
    location = [part for part in error["loc"] if part not in ("body", "query", "path")]
    field = str(location[0]) if location else ""
    template = _MESSAGES.get(error["type"])
    if template:
        message = template.format(**error.get("ctx", {}))
    else:
        message = error["msg"].removeprefix("Value error, ")
    return field, f"{terms.fill(FIELD_LABELS.get(field, field or 'Datos'))}: {message}."


def validation_error_handler(_: Request, exc: RequestValidationError):
    described = [_describe(error) for error in exc.errors()]
    return JSONResponse(
        status_code=422,
        content={
            "detail": " ".join(text for _, text in described),
            "fields": [field for field, _ in described],
        },
    )
