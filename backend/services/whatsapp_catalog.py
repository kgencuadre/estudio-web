"""Mensajes interactivos con botones, listas y fichas del catálogo por WhatsApp (P088)."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.models import Conversation, Message, Package, utcnow
from backend.services.inbox import add_message, reaches_meta
from backend.services.whatsapp import send_whatsapp_message


async def send_interactive_buttons(
    db: Session,
    conv: Conversation,
    *,
    body: str,
    buttons: list[dict[str, str]],
    author: str = "",
) -> Message:
    """Envía un mensaje con hasta 3 botones de respuesta rápida."""
    if conv.channel != "whatsapp":
        raise HTTPException(status_code=400, detail="Solo disponible para conversaciones de WhatsApp.")
    clean_body = body.strip()
    if not clean_body or not buttons:
        raise HTTPException(status_code=400, detail="Texto y al menos un botón son obligatorios.")

    wa_buttons = [
        {"type": "reply", "reply": {"id": str(b.get("id") or f"btn_{i}"), "title": str(b.get("title") or "")[:20]}}
        for i, b in enumerate(buttons[:3])
        if (b.get("title") or "").strip()
    ]
    if not wa_buttons:
        raise HTTPException(status_code=400, detail="Los botones deben tener título.")

    ext_id = ""
    if reaches_meta(conv.channel, conv.session_key, conv.phone):
        res = await send_whatsapp_message(
            conv.phone,
            msg_type="interactive",
            interactive={"type": "button", "body": {"text": clean_body}, "action": {"buttons": wa_buttons}},
        )
        if not res.get("sent"):
            raise HTTPException(status_code=502, detail=res.get("reason") or "No se pudo enviar los botones.")
        ext_id = res.get("message_id", "")

    msg = add_message(db, conv.id, role="assistant", content=clean_body, external_id=ext_id, author=author, status="enviado")
    conv.updated_at = utcnow()
    db.commit()
    return msg


async def send_interactive_list(
    db: Session,
    conv: Conversation,
    *,
    body: str,
    button_label: str,
    rows: list[dict[str, str]],
    author: str = "",
) -> Message:
    """Envía una lista desplegable de opciones (hasta 10 filas)."""
    if conv.channel != "whatsapp":
        raise HTTPException(status_code=400, detail="Solo disponible para conversaciones de WhatsApp.")
    clean_body = body.strip()
    if not clean_body or not rows:
        raise HTTPException(status_code=400, detail="Texto y opciones son obligatorios.")
    wa_rows = [
        {
            "id": str(r.get("id") or f"row_{i}"),
            "title": str(r.get("title") or "")[:24],
            "description": str(r.get("description") or "")[:72],
        }
        for i, r in enumerate(rows[:10])
        if (r.get("title") or "").strip()
    ]
    if not wa_rows:
        raise HTTPException(status_code=400, detail="Las opciones deben tener título.")
    ext_id = ""
    if reaches_meta(conv.channel, conv.session_key, conv.phone):
        res = await send_whatsapp_message(
            conv.phone,
            msg_type="interactive",
            interactive={
                "type": "list",
                "body": {"text": clean_body},
                "action": {"button": button_label[:20] or "Ver opciones", "sections": [{"title": "Opciones", "rows": wa_rows}]},
            },
        )
        if not res.get("sent"):
            raise HTTPException(status_code=502, detail=res.get("reason") or "No se pudo enviar la lista.")
        ext_id = res.get("message_id", "")

    msg = add_message(db, conv.id, role="assistant", content=clean_body, external_id=ext_id, author=author, status="enviado")
    conv.updated_at = utcnow()
    db.commit()
    return msg


async def send_catalog_package(
    db: Session,
    conv: Conversation,
    *,
    package_id: int,
    author: str = "",
) -> Message:
    """Envía la ficha de un servicio del catálogo con botones para reservar o consultar."""
    pkg = db.query(Package).filter(Package.id == package_id).first()
    if not pkg:
        raise HTTPException(status_code=404, detail="Servicio no encontrado en el catálogo.")
    summary = f"{pkg.name} — {pkg.price}\n{pkg.description}".strip()
    return await send_interactive_buttons(
        db,
        conv,
        body=summary,
        buttons=[
            {"id": f"book_{pkg.id}", "title": "Reservar"},
            {"id": f"info_{pkg.id}", "title": "Más detalles"},
        ],
        author=author,
    )
