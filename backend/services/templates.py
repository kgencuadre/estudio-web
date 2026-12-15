"""Ventana de 24 horas y plantillas de WhatsApp Business (P086)."""
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import Conversation, Message, WhatsAppTemplate, utcnow
from backend.services.inbox import add_message, reaches_meta
from backend.services.whatsapp import send_whatsapp_message


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def window_status(
    db: Session,
    conv: Conversation,
    *,
    last_user_at: datetime | None = None,
    has_last_user_hint: bool = False,
) -> dict[str, Any]:
    """Calcula si la ventana de 24 h de WhatsApp está abierta y cuántos segundos quedan."""
    if not reaches_meta(conv.channel, conv.session_key, conv.phone):
        return {"open": True, "seconds_left": None, "requires_template": False}

    if not has_last_user_hint:
        last_user = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id, Message.role == "user", Message.hidden.is_not(True))
            .order_by(Message.created_at.desc(), Message.id.desc())
            .first()
        )
        last_user_at = last_user.created_at if last_user else None

    if not last_user_at:
        return {"open": True, "seconds_left": None, "requires_template": False}

    expires_at = _aware(last_user_at) + timedelta(hours=24)
    remaining = int((expires_at - utcnow()).total_seconds())
    is_open = remaining > 0
    return {
        "open": is_open,
        "seconds_left": max(0, remaining),
        "requires_template": not is_open,
    }


def list_templates(db: Session) -> list[WhatsAppTemplate]:
    return db.query(WhatsAppTemplate).order_by(WhatsAppTemplate.id.desc()).all()


async def create_template(
    db: Session,
    *,
    name: str,
    body: str,
    category: str = "UTILITY",
    language: str = "es",
) -> WhatsAppTemplate:
    clean_name = name.strip().lower().replace(" ", "_")
    if not clean_name or not body.strip():
        raise HTTPException(status_code=400, detail="Nombre y texto de la plantilla son obligatorios.")
    existing = db.query(WhatsAppTemplate).filter(WhatsAppTemplate.name == clean_name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Ya existe una plantilla con ese nombre.")

    status = "PENDING"
    meta_id = ""
    waba_id = getattr(settings, "WHATSAPP_WABA_ID", "") or settings.WHATSAPP_PHONE_NUMBER_ID
    if settings.WHATSAPP_ACCESS_TOKEN and waba_id:
        url = f"https://graph.facebook.com/v21.0/{waba_id}/message_templates"
        headers = {"Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}", "Content-Type": "application/json"}
        payload = {
            "name": clean_name,
            "category": category.upper(),
            "language": language,
            "components": [{"type": "BODY", "text": body.strip()}],
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=headers, json=payload)
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=f"No se pudo conectar con Meta: {exc}") from exc
        if not resp.is_success:
            raise HTTPException(status_code=502, detail=f"Meta rechazó la plantilla ({resp.status_code}).")
        data = resp.json()
        status = data.get("status", "PENDING")
        meta_id = data.get("id", "")

    tpl = WhatsAppTemplate(
        name=clean_name,
        category=category.upper(),
        language=language,
        body=body.strip(),
        status=status,
        meta_id=meta_id,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return tpl


async def sync_templates(db: Session) -> list[WhatsAppTemplate]:
    """Sincroniza plantillas y sus estados desde Meta (o simulador)."""
    waba_id = getattr(settings, "WHATSAPP_WABA_ID", "") or settings.WHATSAPP_PHONE_NUMBER_ID
    if not settings.WHATSAPP_ACCESS_TOKEN or not waba_id:
        return list_templates(db)

    url = f"https://graph.facebook.com/v21.0/{waba_id}/message_templates"
    headers = {"Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, headers=headers)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"No se pudo conectar con Meta: {exc}") from exc
    if not resp.is_success:
        raise HTTPException(status_code=502, detail=f"Meta no entregó las plantillas ({resp.status_code}).")
    items = (resp.json() or {}).get("data") or []

    existing_by_name = {t.name: t for t in list_templates(db)}
    for item in items:
        name = item.get("name", "")
        if not name:
            continue
        body_text = ""
        for comp in item.get("components") or []:
            if comp.get("type") == "BODY":
                body_text = comp.get("text", "")
                break
        tpl = existing_by_name.get(name)
        if tpl is None:
            tpl = WhatsAppTemplate(
                name=name,
                category=item.get("category", "UTILITY"),
                language=item.get("language", "es"),
                body=body_text or name,
                status=item.get("status", "PENDING"),
                meta_id=item.get("id", ""),
            )
            db.add(tpl)
        else:
            tpl.status = item.get("status", tpl.status)
            if body_text:
                tpl.body = body_text
    db.commit()
    return list_templates(db)


def render_template_body(body: str, params: list[str]) -> str:
    rendered = body
    for idx, val in enumerate(params, start=1):
        rendered = rendered.replace(f"{{{{{idx}}}}}", val)
    return rendered


async def send_template_to_conversation(
    db: Session,
    conv: Conversation,
    *,
    template_id: int,
    params: list[str] | None = None,
    author: str = "",
) -> Message:
    if conv.channel != "whatsapp":
        raise HTTPException(status_code=400, detail="Las plantillas solo aplican a conversaciones de WhatsApp.")
    tpl = db.query(WhatsAppTemplate).filter(WhatsAppTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    if tpl.status != "APPROVED":
        raise HTTPException(status_code=400, detail="Solo se pueden enviar plantillas aprobadas.")

    clean_params = [str(p) for p in (params or [])]
    rendered = render_template_body(tpl.body, clean_params)
    ext_id = ""
    if reaches_meta(conv.channel, conv.session_key, conv.phone):
        components = []
        if clean_params:
            components.append(
                {
                    "type": "body",
                    "parameters": [{"type": "text", "text": p} for p in clean_params],
                }
            )
        result = await send_whatsapp_message(
            conv.phone,
            msg_type="template",
            template={
                "name": tpl.name,
                "language": {"code": tpl.language},
                "components": components,
            },
        )
        if not result.get("sent"):
            raise HTTPException(status_code=502, detail=result.get("reason") or "No se pudo enviar la plantilla.")
        ext_id = result.get("message_id", "")

    msg = add_message(
        db,
        conv.id,
        role="assistant",
        content=rendered,
        external_id=ext_id,
        author=author,
        status="enviado",
    )
    conv.updated_at = utcnow()
    db.commit()
    return msg
