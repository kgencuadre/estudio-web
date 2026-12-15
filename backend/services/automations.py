import json
import re
import secrets
from pathlib import Path
import httpx
from sqlalchemy.orm import Session, object_session

from backend.services import modules, terms
from backend.services import business
from backend.config import BASE_DIR, settings
from backend.models import (
    Appointment,
    AutomationRun,
    AutomationWorkflow,
    Client,
    Conversation,
    Gallery,
    MessageContentSettings,
    Package,
)
from backend.services.clients import find_existing_client
from backend.services.agenda import find_appointment_conflict
from backend.services.galleries import compute_expires_at
from backend.services.mailer import get_or_create_email_config, send_email_smtp
from backend.services.privacy import anonymize, known_names
from backend.services.message_content import read_message_content_settings, render_message_template


DEFAULT_SALE_NODES = [
    {
        "id": "node_trigger_1",
        "type": "trigger",
        "action": "sale_closed",
        "label": "Bot cierra una venta",
        "enabled": True,
        "config": {},
    },
    {
        "id": "node_action_client",
        "type": "action",
        "action": "create_client",
        "label": "Agregar Cliente a Base de Datos",
        "enabled": True,
        "config": {"color_tag": "#10b981", "tag_label": "Venta Bot"},
    },
    {
        "id": "node_action_agenda",
        "type": "action",
        "action": "create_appointment",
        "label": "Agendar en Agenda Interna",
        # The bot may use a fallback time when a client has not chosen one.
        # Keep automatic calendar booking off until the owner enables it.
        "enabled": False,
        "config": {"status": "confirmada"},
    },
    {
        "id": "node_action_gallery",
        "type": "action",
        "action": "create_gallery",
        "label": "Crear galería protegida por PIN",
        "enabled": False,
        "config": {},
    },
]


def _sale_nodes(db: Session) -> list[dict]:
    """Sin galerías en el rubro, la venta no ofrece crear una."""
    galleries = modules.enabled(db)["galerias"]
    return [node for node in DEFAULT_SALE_NODES if galleries or node["action"] != "create_gallery"]


DEFAULT_BOOKING_NODES = [
    {
        "id": "node_trigger_booking",
        "type": "trigger",
        "action": "booking_requested",
        "label": "Cliente envía solicitud de reserva web",
        "enabled": True,
        "config": {},
    },
    {
        "id": "node_action_booking_lead",
        "type": "action",
        "action": "create_client",
        "label": "Guardar prospecto en CRM",
        "enabled": True,
        "config": {"color_tag": "#f59e0b", "tag_label": "Solicitud web"},
    },
]


DEFAULT_STAR_NODES = [
    {
        "id": "node_trigger_star",
        "type": "trigger",
        "action": "chat_starred",
        "label": "Se marca un chat con estrella ★",
        "enabled": True,
        "config": {},
    },
    {
        "id": "node_action_export_md",
        "type": "action",
        "action": "export_chat_md",
        "label": "Exportar chat a Entrenamiento IA (.md)",
        "enabled": True,
        "config": {},
    },
]


DEFAULT_APPOINTMENT_EMAIL_NODES = [
    {"id": "node_trigger_appointment_email", "type": "trigger", "action": "appointment_created", "label": "Se agenda una cita", "enabled": True, "config": {}},
    {"id": "node_action_appointment_email", "type": "action", "action": "send_email", "label": "Enviar confirmación de cita por correo", "enabled": True, "config": {"template_id": "appointment_confirmation"}},
]

DEFAULT_INCOMING_MESSAGE_NODES = [
    {"id": "trigger_incoming_message", "type": "trigger", "action": "incoming_message", "label": "Llega un mensaje nuevo", "enabled": True, "config": {}},
    {"id": "push_admin_incoming_message", "type": "action", "action": "send_admin_push", "label": "Avisar a administración por push", "enabled": True, "config": {"message": "Nuevo mensaje de {name} en {channel}: {notes}"}},
]


UNVERIFIED_SOURCES = frozenset({"chat", "web_form"})

def ensure_default_workflows(db: Session) -> None:
    workflows = db.query(AutomationWorkflow).all()
    existing_names = {w.name for w in workflows}
    created = []
    changed_existing = False
    for status, label, template_id in [
        ("pendiente", "Cita pendiente → Correo", "appointment_pending"),
        ("confirmada", "Cita confirmada → Correo", "appointment_confirmed"),
        ("completada", "Cita completada → Correo", "appointment_completed"),
        ("cancelada", "Cita cancelada → Correo", "appointment_cancelled"),
    ]:
        if label not in existing_names:
            created.append(AutomationWorkflow(
                name=label,
                description=f"Envía la plantilla editable cuando una cita cambia al estado {status}. Actívala cuando quieras usarla.",
                trigger_type="appointment_status_changed",
                is_active=False,
                nodes_json=json.dumps([
                    {"id": f"trigger_{status}", "type": "trigger", "action": "appointment_status_changed", "label": "Cambia el estado de una cita", "enabled": True, "config": {}},
                    {"id": f"condition_{status}", "type": "condition", "action": "filter", "label": f"Solo si queda {status}", "enabled": True, "config": {"field": "status", "operator": "equals", "value": status}},
                    {"id": f"email_{status}", "type": "action", "action": "send_email", "label": "Enviar correo al cliente", "enabled": True, "config": {"template_id": template_id}},
                ], ensure_ascii=False),
            ))
    updated_label = "Cita actualizada → Correo"
    if updated_label not in existing_names:
        created.append(AutomationWorkflow(
            name=updated_label,
            description="Envía la plantilla editable cuando cambian los datos de una cita. Actívala cuando quieras usarla.",
            trigger_type="appointment_updated",
            is_active=False,
            nodes_json=json.dumps([
                {"id": "trigger_appointment_updated", "type": "trigger", "action": "appointment_updated", "label": "Se actualizan los datos de una cita", "enabled": True, "config": {}},
                {"id": "email_appointment_updated", "type": "action", "action": "send_email", "label": "Enviar correo al cliente", "enabled": True, "config": {"template_id": "appointment_updated"}},
            ], ensure_ascii=False),
        ))
    incoming_message_label = "Mensaje nuevo → Push a administración"
    if incoming_message_label not in existing_names:
        created.append(AutomationWorkflow(
            name=incoming_message_label,
            description="Envía una notificación push a los dispositivos suscritos desde el panel de administración por cada mensaje entrante.",
            trigger_type="incoming_message",
            is_active=True,
            nodes_json=json.dumps(DEFAULT_INCOMING_MESSAGE_NODES, ensure_ascii=False),
        ))
    # Keep the built-in sales workflow safe on databases created by older versions.
    for workflow in workflows:
        if workflow.name in {
            "Venta cerrada por IA → Cliente + Agenda",
            "Nueva solicitud web → Prospecto CRM",
        }:
            try:
                nodes = json.loads(workflow.nodes_json or "[]")
            except Exception:
                nodes = []
            changed = False
            for node in nodes:
                if (
                    workflow.name == "Venta cerrada por IA → Cliente + Agenda"
                    and node.get("action") == "create_appointment"
                    and node.get("enabled", True)
                ):
                    node["enabled"] = False
                    changed = True
                if (
                    workflow.name == "Venta cerrada por IA → Cliente + Agenda"
                    and node.get("action") == "create_gallery"
                    and node.get("label") != "Crear galería protegida por PIN"
                ):
                    node["label"] = "Crear galería protegida por PIN"
                    changed = True
            if workflow.name == "Nueva solicitud web → Prospecto CRM":
                filtered = [
                    node for node in nodes
                    if not (
                        node.get("action") == "add_client_note"
                        and str((node.get("config") or {}).get("note", "")).startswith("Solicitud web:")
                    )
                ]
                if len(filtered) != len(nodes):
                    nodes = filtered
                    changed = True
            if changed:
                workflow.nodes_json = json.dumps(nodes, ensure_ascii=False)
                db.add(workflow)
                changed_existing = True
    if "Venta cerrada por IA → Cliente + Agenda" not in existing_names:
        created.append(AutomationWorkflow(
            name="Venta cerrada por IA → Cliente + Agenda",
            description="Cuando el chatbot cierra una venta en la web o WhatsApp, ejecuta los nodos activos en cadena.",
            trigger_type="sale_closed",
            is_active=True,
            nodes_json=json.dumps(_sale_nodes(db), ensure_ascii=False),
        ))
    if "Estrella en Chat ★ → Exportar a Entrenamiento IA" not in existing_names:
        created.append(AutomationWorkflow(
            name="Estrella en Chat ★ → Exportar a Entrenamiento IA",
            description="Cada vez que marcas un chat con estrella, guarda la conversación en Markdown para que el bot aprenda.",
            trigger_type="chat_starred",
            is_active=True,
            nodes_json=json.dumps(DEFAULT_STAR_NODES, ensure_ascii=False),
        ))
    if "Nueva solicitud web → Prospecto CRM" not in existing_names:
        created.append(AutomationWorkflow(
            name="Nueva solicitud web → Prospecto CRM",
            description="Guarda las solicitudes de reserva como prospectos y conserva su mensaje para el seguimiento comercial.",
            trigger_type="booking_requested",
            is_active=True,
            nodes_json=json.dumps(DEFAULT_BOOKING_NODES, ensure_ascii=False),
        ))
    if "Cita agendada → Confirmación por correo" not in existing_names:
        created.append(AutomationWorkflow(
            name="Cita agendada → Confirmación por correo",
            description="Envía automáticamente la plantilla editable de confirmación al correo del cliente cuando se agenda una cita.",
            trigger_type="appointment_created",
            is_active=True,
            nodes_json=json.dumps(DEFAULT_APPOINTMENT_EMAIL_NODES, ensure_ascii=False),
        ))
    if created or changed_existing:
        if created:
            db.add_all(created)
        db.commit()


def export_conversation_to_markdown(conv: Conversation) -> Path:
    """Export a conversation thread to conocimiento/conversaciones/ as a clean Markdown file."""
    conv_dir = BASE_DIR / "conocimiento" / "conversaciones"
    conv_dir.mkdir(parents=True, exist_ok=True)
    out_path = conv_dir / f"estrella_chat_{conv.id}.md"
    lines = [
        f"# Conversación destacada: chat {conv.id}",
        f"- Canal: {conv.channel}",
        "",
    ]
    for msg in conv.messages:
        speaker = "Cliente" if msg.role == "user" else terms.fill("{Negocio}")
        lines.append(f"**{speaker}:** {msg.content}")
    names = known_names(object_session(conv))
    out_path.write_text(anonymize("\n".join(lines), names) + "\n", encoding="utf-8")
    return out_path


def dispatch_board_notice(
    db: Session, *, conversation_id: int | None, client_id: int | None, message: str
) -> tuple[bool, str]:
    """Envía un aviso de tablero por el canal real del cliente. Devuelve (salió, motivo si no)."""
    from backend.models import Conversation, Message
    from backend.services.delivery import deliver_notice

    conv = db.get(Conversation, conversation_id) if conversation_id else None
    if conv is None and client_id:
        conv = db.query(Conversation).filter(Conversation.client_id == client_id).order_by(Conversation.id.desc()).first()
    if conv is None:
        return False, "El cliente no tiene una conversación para avisarle."
    delivered, reason = deliver_notice(db, conv, message)
    if not delivered:
        return False, reason
    db.add(Message(conversation_id=conv.id, role="assistant", content=message, author="Tablero"))
    db.commit()
    return True, ""


def _send_whatsapp_sync(to_phone: str, message: str) -> bool:
    if not settings.WHATSAPP_ACCESS_TOKEN or not settings.WHATSAPP_PHONE_NUMBER_ID:
        return False
    url = f"https://graph.facebook.com/v21.0/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
    headers = {
        "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": to_phone,
        "type": "text",
        "text": {"body": message},
    }
    try:
        resp = httpx.post(url, headers=headers, json=payload, timeout=12.0)
        return resp.is_success
    except Exception:
        return False


def _find_target_conversations(db: Session, context: dict) -> list[Conversation]:
    conv_id = context.get("conversation_id")
    if conv_id:
        conv = db.query(Conversation).filter(Conversation.id == int(conv_id)).first()
        return [conv] if conv else []
    phone = (context.get("phone") or "").strip()
    c_digits = "".join(ch for ch in phone if ch.isdigit())
    if len(c_digits) < 6:
        return []
    matched = []
    for conv in db.query(Conversation).all():
        conv_digits = "".join(ch for ch in (conv.phone or "") if ch.isdigit())
        if conv_digits and (conv_digits.endswith(c_digits[-8:]) or c_digits.endswith(conv_digits[-8:])):
            matched.append(conv)
    return matched


def _slugify(text: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return f"{clean or 'galeria'}-{secrets.token_hex(8)}"


def _link_conversations(db: Session, client: Client) -> None:
    if not client.phone:
        return
    c_digits = "".join(ch for ch in client.phone if ch.isdigit())
    if len(c_digits) < 6:
        return
    unlinked = db.query(Conversation).filter(Conversation.client_id.is_(None)).all()
    for conv in unlinked:
        conv_digits = "".join(ch for ch in (conv.phone or "") if ch.isdigit())
        if conv_digits and (conv_digits.endswith(c_digits[-8:]) or c_digits.endswith(conv_digits[-8:])):
            conv.client_id = client.id


def _eval_condition(cfg: dict, context: dict) -> tuple[bool, str]:
    """Evaluate a single condition node config against the trigger context."""
    field = (cfg.get("field") or "package_name").strip()
    op = (cfg.get("operator") or "contains").strip()
    expected = str(cfg.get("value") or "").strip()

    if field == "chat_label":
        labels = context.get("labels") or []
        if isinstance(labels, str):
            labels = [x.strip() for x in labels.split(",") if x.strip()]
        label_single = str(context.get("chat_label") or "").strip()
        all_labels = [str(l).strip().lower() for l in labels if str(l).strip()]
        if label_single:
            all_labels.append(label_single.lower())
        exp_l = expected.lower()
        if op == "not_empty":
            return bool(all_labels), "etiqueta no vacía"
        if op == "not_equals":
            return exp_l not in all_labels, f"etiqueta != '{expected}'"
        if op == "equals":
            return exp_l in all_labels, f"etiqueta == '{expected}'"
        return any(exp_l in lbl for lbl in all_labels), f"etiqueta contiene '{expected}'"

    actual_raw = context.get(field, "")
    actual_str = "" if actual_raw is None else str(actual_raw).strip()

    if op == "not_empty":
        ok = bool(actual_str)
        return ok, f"{field} no vacío"
    if op == "equals":
        ok = actual_str.lower() == expected.lower()
        return ok, f"{field} == '{expected}'"
    if op == "not_equals":
        ok = actual_str.lower() != expected.lower()
        return ok, f"{field} != '{expected}'"
    if op in ("gte", "lte"):
        try:
            a_num = float(actual_raw or 0)
            e_num = float(expected or 0)
            ok = a_num >= e_num if op == "gte" else a_num <= e_num
            sym = ">=" if op == "gte" else "<="
            return ok, f"{field} {sym} {expected}"
        except ValueError:
            return False, f"{field} numérico inválido"
    # default: contains
    ok = expected.lower() in actual_str.lower()
    return ok, f"{field} contiene '{expected}'"


def _render_template(template: str, context: dict) -> str:
    """Safely substitute known placeholders in WhatsApp message templates."""
    replacements = {
        "{name}": str(context.get("name") or "Cliente"),
        "{workflow}": str(context.get("workflow") or "automatización"),
        "{channel}": str(context.get("channel") or "web"),
        "{package_name}": str(context.get("package_name") or terms.fill("{Cita}")),
        "{date}": str(context.get("date") or "por confirmar"),
        "{time}": str(context.get("time") or ""),
        "{amount}": str(context.get("amount") or ""),
        "{notes}": str(context.get("notes") or ""),
        "{gallery_url}": str(context.get("gallery_url") or ""),
        "{policies}": str(context.get("policies") or ""),
        "{gallery_pin}": str(context.get("gallery_pin") or ""),
        "{duration}": str(context.get("duration") or context.get("duration_minutes") or "60"),
        "{duration_minutes}": str(context.get("duration_minutes") or context.get("duration") or "60"),
        "{studio_name}": str(context.get("studio_name") or business.profile().name),
    }
    text = template
    for k, v in replacements.items():
        text = text.replace(k, v)
    return text


def execute_trigger(
    db: Session,
    trigger_type: str,
    context: dict,
    workflow_id: int | None = None,
) -> list[dict]:
    """Execute active workflows matching trigger_type (or a specific workflow_id) and log each run."""
    ensure_default_workflows(db)
    query = db.query(AutomationWorkflow).filter(AutomationWorkflow.trigger_type == trigger_type)
    if workflow_id is not None:
        query = query.filter(AutomationWorkflow.id == workflow_id)
    else:
        query = query.filter(AutomationWorkflow.is_active.is_(True))
    workflows = query.all()

    results = []
    for wf in workflows:
        try:
            nodes = json.loads(wf.nodes_json or "[]")
        except Exception:
            nodes = []

        actions_done: list[str] = []
        created_client: Client | None = None
        run_status = "ok"
        # Lo que pide el público (chat o formulario web) no está comprobado: no pisa datos ni toca a terceros.
        unverified = context.get("source") in UNVERIFIED_SOURCES
        verified = (context.get("verified_phone") or "").strip()

        for node in nodes:
            if not node.get("enabled", True) or node.get("type") == "trigger":
                continue

            cfg = node.get("config") or {}
            if node.get("type") == "condition":
                passed, desc = _eval_condition(cfg, context)
                if not passed:
                    actions_done.append(f"Detenido (condición no cumplida: {desc})")
                    run_status = "skipped"
                    break
                actions_done.append(f"Condición OK ({desc})")
                continue

            action = node.get("action")

            if action == "create_client":
                phone = (context.get("phone") or "").strip()
                name = (context.get("name") or "Cliente Nuevo").strip()
                pkg_name = (context.get("package_name") or "").strip()
                amount = float(context.get("amount") or 0)
                pkg = (
                    db.query(Package).filter(Package.name.ilike(f"%{pkg_name}%")).first()
                    if pkg_name
                    else None
                )
                if pkg and amount == 0:
                    amount = pkg.price

                # Avoid duplicate client if same phone already exists
                existing = None
                if phone:
                    existing = find_existing_client(db, phone)

                if existing and unverified:
                    created_client = existing if verified else None
                    actions_done.append(f"Cliente ya registrado, sin cambios: {existing.name} (revisar reserva)")
                elif existing:
                    created_client = existing
                    if pkg_name:
                        created_client.package_name = pkg_name
                    if amount > 0:
                        created_client.amount_paid = amount
                    if context.get("date"):
                        created_client.session_date = context["date"]
                    incoming_note = (context.get("notes") or "").strip()
                    if incoming_note and incoming_note not in (created_client.notes or ""):
                        created_client.notes = f"{(created_client.notes or '').strip()}\n{incoming_note}".strip()
                    if context.get("email") and not created_client.email:
                        created_client.email = context["email"].strip()
                    db.commit()
                    actions_done.append(f"Cliente actualizado: {created_client.name}")
                else:
                    created_client = Client(
                        name=name,
                        phone=phone,
                        email=(context.get("email") or "").strip(),
                        color_tag=cfg.get("color_tag", "#10b981"),
                        tag_label=cfg.get("tag_label", "Venta Bot"),
                        package_id=pkg.id if pkg else None,
                        package_name=pkg.name if pkg else pkg_name,
                        amount_paid=0 if unverified else amount,
                        session_date=(context.get("date") or "").strip(),
                        notes=(context.get("notes") or "Registrado automáticamente por el bot").strip(),
                    )
                    db.add(created_client)
                    db.commit()
                    db.refresh(created_client)
                    if not unverified or verified:
                        _link_conversations(db, created_client)
                    db.commit()
                    actions_done.append(f"Cliente creado: {created_client.name}")

            elif action == "create_appointment":
                session_date = (context.get("date") or "").strip()
                session_time = (context.get("time") or "").strip()
                if not session_date or not session_time:
                    actions_done.append("Cita omitida (fecha u hora sin confirmar)")
                    continue
                client_phone = (context.get("phone") or "").strip()
                duplicate = None
                if client_phone:
                    duplicate = (
                        db.query(Appointment)
                        .filter(
                            Appointment.date == session_date,
                            Appointment.time == session_time,
                            Appointment.phone == client_phone,
                            Appointment.status != "cancelada",
                        )
                        .first()
                    )
                if duplicate:
                    actions_done.append(f"Cita omitida (ya existe para {session_date} {session_time})")
                    continue
                conflict = find_appointment_conflict(db, session_date, session_time)
                if conflict:
                    actions_done.append(f"Cita omitida por conflicto ({session_date} {session_time})")
                    continue
                title = f"{terms.fill('{Cita}')}: {context.get('name', 'Cliente')} ({context.get('package_name') or terms.fill('{Servicio}')})"
                appt = Appointment(
                    title=title[:180],
                    client_id=created_client.id if created_client else None,
                    client_name=(context.get("name") or "").strip(),
                    phone=(context.get("phone") or "").strip(),
                    package_name=(context.get("package_name") or "").strip(),
                    date=session_date,
                    time=session_time,
                    status="pendiente" if unverified else cfg.get("status", "confirmada"),
                    notes=(context.get("notes") or "").strip(),
                    created_by="bot",
                )
                db.add(appt)
                db.commit()
                from backend.services.board import ensure_card_for_appointment
                ensure_card_for_appointment(db, appt)
                actions_done.append(f"Cita agendada ({session_date} {session_time})")

            elif action == "create_gallery" and unverified:
                actions_done.append("Galería omitida (reserva sin confirmar)")

            elif action == "create_gallery":
                title = f"{terms.fill('{Cita}')} {context.get('name', 'Cliente')}"
                slug = _slugify(title)
                exp_days_raw = cfg.get("expires_days")
                expires_at = None
                if exp_days_raw:
                    try:
                        expires_at = compute_expires_at(int(exp_days_raw), "days")
                    except ValueError:
                        expires_at = None
                gal = Gallery(
                    client_id=created_client.id if created_client else None,
                    slug=slug,
                    title=title,
                    event_date=(context.get("date") or "").strip(),
                    allow_download=True,
                    is_public=True,
                    access_pin=secrets.token_hex(4),
                    expires_at=expires_at,
                )
                db.add(gal)
                db.commit()
                db.refresh(gal)
                context["gallery_url"] = f"/cliente/galeria/{slug}"
                context["gallery_pin"] = gal.access_pin
                actions_done.append(f"Galería creada (/cliente/galeria/{slug}, PIN {gal.access_pin})")

            elif action == "send_email" and unverified:
                actions_done.append("Correo omitido (reserva sin confirmar)")

            elif action == "send_email":
                content_settings = read_message_content_settings(db)
                if trigger_type == "appointment_created" and not content_settings["appointment_email_enabled"]:
                    actions_done.append("Correo automático de cita desactivado")
                    continue
                email_client = created_client
                if not email_client and context.get("client_id"):
                    email_client = db.query(Client).filter(Client.id == int(context["client_id"])).first()
                email_addr = (context.get("email") or (email_client.email if email_client else "") or "").strip()
                if not email_addr:
                    actions_done.append("Correo omitido (cliente sin email)")
                else:
                    email_cfg = get_or_create_email_config(db)
                    template_id = cfg.get("template_id") or "appointment_confirmation"
                    if trigger_type == "appointment_created" and template_id == "appointment_confirmation":
                        template_id = {
                            "pendiente": "appointment_pending",
                            "confirmada": "appointment_confirmed",
                            "completada": "appointment_completed",
                            "cancelada": "appointment_cancelled",
                        }.get(str(context.get("status") or "confirmada"), "appointment_confirmation")
                    template = content_settings["email_templates"].get(template_id) or content_settings["email_templates"]["appointment_confirmation"]
                    ctx_with_policies = {**context, "policies": email_cfg.service_policies or "", "studio_name": email_cfg.sender_name or business.profile().name}
                    subject_template = (cfg.get("subject") or template.get("subject") or "Confirmación de tu sesión").strip()
                    body_tpl = (cfg.get("body") or template.get("body") or "Hola {name}, tu cita quedó agendada para el {date} a las {time}.").strip()
                    subj = render_message_template(subject_template, ctx_with_policies)
                    body = render_message_template(body_tpl, ctx_with_policies)
                    try:
                        send_email_smtp(
                            db,
                            to_email=email_addr,
                            to_name=context.get("name") or (email_client.name if email_client else ""),
                            client_id=email_client.id if email_client else None,
                            subject=subj,
                            body=body,
                            template_used=template_id,
                        )
                        actions_done.append(f"Correo enviado a {email_addr}")
                    except Exception as exc:
                        actions_done.append(f"Correo falló para {email_addr}: {exc}")

            elif action == "send_instagram":
                ig_id = (context.get("instagram_id") or "").strip()
                if not ig_id:
                    for conv in _find_target_conversations(db, context):
                        if conv.channel == "instagram" and conv.session_key.startswith("ig:"):
                            ig_id = conv.session_key.removeprefix("ig:")
                            break
                raw_msg = (cfg.get("message") or "Hola {name}, confirmamos tu {package_name}.").strip()
                msg = _render_template(raw_msg, context)
                if not ig_id:
                    actions_done.append("Instagram omitido (sin ID de DM)")
                elif not settings.INSTAGRAM_ACCESS_TOKEN:
                    actions_done.append(f"Instagram DM falló ({ig_id}): falta el token de acceso")
                else:
                    try:
                        acct = settings.INSTAGRAM_ACCOUNT_ID.strip() or "me"
                        version = settings.META_GRAPH_API_VERSION.strip() or "v27.0"
                        r = httpx.post(
                            f"https://graph.facebook.com/{version}/{acct}/messages",
                            headers={"Authorization": f"Bearer {settings.INSTAGRAM_ACCESS_TOKEN.strip()}"},
                            json={"recipient": {"id": ig_id}, "message": {"text": msg}},
                            timeout=12.0,
                        )
                        actions_done.append(
                            f"Instagram DM enviado ({ig_id})" if r.is_success else f"Instagram DM falló ({r.status_code})"
                        )
                    except Exception:
                        actions_done.append(f"Instagram DM falló ({ig_id})")

            elif action == "send_whatsapp":
                phone = (context.get("phone") or "").strip()
                raw_msg = (cfg.get("message") or "Hola {name}, confirmamos tu {package_name}.").strip()
                msg = _render_template(raw_msg, context)
                if unverified and not verified:
                    actions_done.append("WhatsApp omitido (número sin comprobar)")
                elif not phone:
                    actions_done.append("WhatsApp omitido (sin teléfono)")
                else:
                    sent = _send_whatsapp_sync(phone, msg)
                    actions_done.append(
                        f"WhatsApp enviado a {phone}" if sent else f"WhatsApp falló ({phone}): revisa la conexión de WhatsApp"
                    )

            elif action == "send_admin_push":
                from backend.services.push_notifications import notify_admins
                message = _render_template(
                    (cfg.get("message") or "Se ejecutó {workflow}").strip(),
                    {**context, "workflow": wf.name},
                )
                delivery = notify_admins(
                    db,
                    title="Aviso de automatización",
                    body=message,
                    url="/admin?tab=automations",
                )
                if not delivery["configured"]:
                    actions_done.append("Push no enviado (faltan claves VAPID en el servidor)")
                elif not delivery.get("available", True):
                    actions_done.append("Push no enviado (falta instalar pywebpush en el servidor)")
                elif not delivery.get("valid", True):
                    actions_done.append("Push no enviado (clave privada VAPID inválida; revisar configuración)")
                elif delivery["subscriptions"] == 0:
                    actions_done.append("Push no enviado (el servidor no tiene dispositivos suscritos)")
                elif delivery["delivered"] == 0:
                    actions_done.append(
                        f"Push sin entrega (0 de {delivery['subscriptions']}; "
                        f"{delivery['failed']} fallido(s); revisar el log del servidor)"
                    )
                else:
                    actions_done.append(
                        f"Push entregado a {delivery['delivered']} de {delivery['subscriptions']} dispositivo(s)"
                    )

            elif action == "pause_ai":
                convs = _find_target_conversations(db, context)
                for conv in convs:
                    conv.ai_paused = True
                db.commit()
                actions_done.append(f"IA pausada en {len(convs)} chat(s)")

            elif action == "add_chat_label":
                label = (cfg.get("label") or "Seguimiento").strip()
                convs = _find_target_conversations(db, context)
                for conv in convs:
                    try:
                        current = json.loads(conv.labels_json or "[]")
                    except Exception:
                        current = []
                    if label and label not in current:
                        current.append(label)
                        conv.labels_json = json.dumps(current, ensure_ascii=False)
                db.commit()
                actions_done.append(f"Etiqueta '{label}' asignada en {len(convs)} chat(s)")

            elif action == "export_chat_md":
                convs = _find_target_conversations(db, context)
                exported = 0
                for conv in convs:
                    export_conversation_to_markdown(conv)
                    exported += 1
                actions_done.append(f"Chat exportado a .md ({exported})")

            elif action == "archive_chat":
                convs = _find_target_conversations(db, context)
                for conv in convs:
                    conv.is_archived = True
                db.commit()
                actions_done.append(f"Chat archivado ({len(convs)})")

            elif action == "add_client_note":
                note_text = _render_template((cfg.get("note") or "Seguimiento pendiente ({package_name})").strip(), context)
                target_client = created_client
                if not target_client and not unverified and context.get("client_id"):
                    target_client = db.query(Client).filter(Client.id == int(context["client_id"])).first()
                if not target_client and not unverified and context.get("phone"):
                    target_client = db.query(Client).filter(Client.phone == context["phone"]).first()
                if target_client:
                    existing_notes = (target_client.notes or "").strip()
                    target_client.notes = f"{existing_notes}\n• {note_text}".strip() if existing_notes else f"• {note_text}"
                    db.commit()
                    actions_done.append(f"Nota agregada a {target_client.name}")
                else:
                    actions_done.append("Nota omitida (sin cliente vinculado)")

        summary = " → ".join(actions_done) if actions_done else "Sin nodos de acción activos"
        if any(" falló" in step for step in actions_done):
            run_status = "error"
        run = AutomationRun(
            workflow_id=wf.id,
            workflow_name=wf.name,
            trigger_type=trigger_type,
            status=run_status,
            summary=summary,
        )
        db.add(run)
        db.commit()
        results.append({"workflow": wf.name, "status": run_status, "summary": summary})
        if not any(action.startswith("Push ") for action in actions_done):
            try:
                from backend.services.push_notifications import notify_admins
                notify_admins(
                    db,
                    title="Automatización ejecutada",
                    body=f"{wf.name}: {summary[:110]}",
                    url="/admin?tab=automations",
                )
            except Exception:
                # Push must not change the outcome of a completed automation.
                pass

    return results
