"""Modo de prueba: cuenta qué haría cada paso de un flujo, sin escribir ni enviar nada."""
import json

from sqlalchemy.orm import Session

from backend.models import AutomationWorkflow
from backend.services.automations import _eval_condition
from backend.services.clients import find_existing_client

WOULD_DO = {
    "create_appointment": "Agendaría una cita ({date} {time})",
    "create_gallery": "Crearía una galería con PIN",
    "send_email": "Enviaría un correo",
    "send_instagram": "Enviaría un mensaje de Instagram",
    "send_whatsapp": "Enviaría un WhatsApp a {phone}",
    "send_admin_push": "Avisaría a administración",
    "pause_ai": "Pausaría la IA en los chats de la persona",
    "add_chat_label": "Etiquetaría los chats como «{label}»",
    "export_chat_md": "Exportaría el chat a un archivo",
    "archive_chat": "Archivaría el chat",
    "add_client_note": "Agregaría una nota al cliente",
}


def _describe(db: Session, node: dict, context: dict) -> str:
    action = node.get("action")
    if action == "create_client":
        existing = find_existing_client(db, context.get("phone", ""), context.get("email", ""))
        return f"Actualizaría al cliente {existing.name}" if existing else f"Crearía el cliente {context.get('name', '')}"
    text = WOULD_DO.get(action)
    if text is None:
        return f"Paso sin acción conocida ({action})"
    label = (node.get("config") or {}).get("label") or "Seguimiento"
    return text.format(
        date=context.get("date", ""), time=context.get("time", ""),
        phone=context.get("phone", ""), label=label,
    )


def _preview_workflow(db: Session, workflow: AutomationWorkflow, context: dict) -> dict:
    try:
        nodes = json.loads(workflow.nodes_json or "[]")
    except json.JSONDecodeError:
        return {"workflow": workflow.name, "status": "prueba", "summary": "El flujo está dañado y no haría nada"}
    steps: list[str] = []
    for node in nodes:
        if not node.get("enabled", True) or node.get("type") == "trigger":
            continue
        if node.get("type") == "condition":
            passed, description = _eval_condition(node.get("config") or {}, context)
            if not passed:
                steps.append(f"Se detendría (condición no cumplida: {description})")
                break
            steps.append(f"Condición OK ({description})")
            continue
        steps.append(_describe(db, node, context))
    summary = " → ".join(steps) if steps else "Sin pasos activos"
    return {"workflow": workflow.name, "status": "prueba", "summary": summary}


def preview_trigger(db: Session, trigger_type: str, context: dict, workflow_id: int | None = None) -> list[dict]:
    query = db.query(AutomationWorkflow).filter(AutomationWorkflow.trigger_type == trigger_type)
    if workflow_id is not None:
        query = query.filter(AutomationWorkflow.id == workflow_id)
    else:
        query = query.filter(AutomationWorkflow.is_active.is_(True))
    return [_preview_workflow(db, workflow, context) for workflow in query.all()]
