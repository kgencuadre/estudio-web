import hmac
import json

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import BroadcastCampaign, Conversation
from backend.schemas import WhatsAppSimRequest
from backend.services.agent import process_chat_message
from backend.services.auth import verify_admin_token
from backend.services.broadcasts import create_broadcast, handle_opt_out_keyword, preview_broadcast, send_broadcast
from backend.services.meta import (
    apply_whatsapp_reaction,
    apply_whatsapp_status,
    parse_whatsapp_message,
    valid_meta_signature,
)
from backend.services.message_buffer import buffer_and_dispatch_webhook
from backend.services.templates import create_template, list_templates, send_template_to_conversation, sync_templates
from backend.services.whatsapp import send_whatsapp_text
from backend.services.whatsapp_catalog import send_catalog_package, send_interactive_buttons, send_interactive_list
from backend.services.whatsapp_links import build_qr_svg, build_wa_link
from backend.services.whatsapp_sync import process_history_sync, process_phone_echoes, process_state_sync

router = APIRouter(prefix="/api/whatsapp", tags=["whatsapp"])


@router.get("/webhook")
def verify_whatsapp_webhook(
    hub_mode: str | None = Query(default=None, alias="hub.mode"),
    hub_verify_token: str | None = Query(default=None, alias="hub.verify_token"),
    hub_challenge: str | None = Query(default=None, alias="hub.challenge"),
):
    """Meta WhatsApp Cloud API webhook verification."""
    expected = settings.WHATSAPP_VERIFY_TOKEN.strip()
    if expected and hub_mode == "subscribe" and hmac.compare_digest(hub_verify_token or "", expected):
        return PlainTextResponse(content=hub_challenge or "", status_code=200)
    raise HTTPException(status_code=403, detail="Token de verificación inválido")


_MAX_WEBHOOK_BYTES = 2 * 1024 * 1024


@router.post("/webhook")
async def receive_whatsapp_webhook(request: Request, db: Session = Depends(get_db)):
    """Receive incoming WhatsApp messages, reactions and statuses from Meta Cloud API."""
    raw_body = await request.body()
    if len(raw_body) > _MAX_WEBHOOK_BYTES:
        raise HTTPException(status_code=413, detail="Payload demasiado grande")
    signature = request.headers.get("X-Hub-Signature-256", "")
    if not valid_meta_signature(raw_body, signature, settings.WHATSAPP_APP_SECRET):
        raise HTTPException(status_code=403, detail="Firma de webhook inválida")

    try:
        body = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail="JSON de webhook inválido") from exc
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="JSON de webhook inválido")
    entries = body.get("entry", [])
    processed = 0

    for entry in entries:
        for change in entry.get("changes", []):
            value = change.get("value", {})
            processed += process_phone_echoes(db, value.get("message_echoes", []))
            processed += process_history_sync(db, value.get("history", []))
            processed += process_state_sync(db, value.get("state_sync", []))

            for status_obj in value.get("statuses", []):
                if apply_whatsapp_status(db, status_obj):
                    processed += 1

            contacts = {c.get("wa_id"): c.get("profile", {}).get("name", "") for c in value.get("contacts", [])}
            for msg in value.get("messages", []):
                from_phone = msg.get("from", "")
                msg_id = msg.get("id", "")
                if not from_phone:
                    continue
                if msg.get("type") == "reaction":
                    if apply_whatsapp_reaction(db, msg):
                        processed += 1
                    continue

                parsed = parse_whatsapp_message(msg)
                if not parsed:
                    continue
                text_body, _kind, _extra = parsed
                handle_opt_out_keyword(db, from_phone, text_body)
                contact_name = contacts.get(from_phone, "")
                queued = await buffer_and_dispatch_webhook(
                    channel="whatsapp",
                    session_key=f"wa:{from_phone}",
                    user_message=text_body,
                    phone=from_phone,
                    client_name=contact_name,
                    external_id=msg_id,
                    send_reply=lambda r, to=from_phone: send_whatsapp_text(to, r),
                )
                if queued:
                    processed += 1

    return {"status": "ok", "processed": processed}


@router.post("/simulate")
def simulate_whatsapp_message(
    payload: WhatsAppSimRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    """Local simulator in Admin panel to test WhatsApp AI sales conversations."""
    clean_phone = payload.phone.strip()
    reply, using_fallback = process_chat_message(
        db,
        channel="whatsapp",
        session_key=f"wa:sim:{clean_phone}",
        user_message=payload.message.strip(),
        phone=clean_phone,
        client_name=payload.name.strip(),
    )
    return {
        "phone": clean_phone,
        "reply": reply,
        "using_fallback": using_fallback,
    }


class TemplateCreateRequest(BaseModel):
    name: str
    body: str
    category: str = "UTILITY"
    language: str = "es"


class TemplateSendRequest(BaseModel):
    template_id: int
    params: list[str] = []


def _template_out(t) -> dict:
    return {
        "id": t.id,
        "name": t.name,
        "category": t.category,
        "language": t.language,
        "body": t.body,
        "status": t.status,
        "meta_id": t.meta_id,
    }


@router.get("/templates")
def get_whatsapp_templates(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return [_template_out(t) for t in list_templates(db)]


@router.post("/templates")
async def create_whatsapp_template(
    payload: TemplateCreateRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    tpl = await create_template(
        db,
        name=payload.name,
        body=payload.body,
        category=payload.category,
        language=payload.language,
    )
    return _template_out(tpl)


@router.post("/templates/sync")
async def sync_whatsapp_templates(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    items = await sync_templates(db)
    return [_template_out(t) for t in items]


@router.post("/conversations/{conv_id}/template")
async def send_whatsapp_template(
    conv_id: int,
    payload: TemplateSendRequest,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    msg = await send_template_to_conversation(
        db,
        conv,
        template_id=payload.template_id,
        params=payload.params,
        author=getattr(request.state, "author", ""),
    )
    return {"ok": True, "message_id": msg.id, "content": msg.content}


class BroadcastPreviewRequest(BaseModel):
    label: str = ""
    template_id: int


class BroadcastCreateRequest(BaseModel):
    name: str
    label_filter: str = ""
    template_id: int
    params: list[str] = []
    scheduled_at: str = ""


def _broadcast_out(c: BroadcastCampaign) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "label_filter": c.label_filter,
        "template_id": c.template_id,
        "scheduled_at": c.scheduled_at,
        "status": c.status,
        "estimated_cost_usd": c.estimated_cost_usd,
        "sent_count": c.sent_count,
        "failed_count": c.failed_count,
        "skipped_opt_out": c.skipped_opt_out,
    }


@router.get("/broadcasts")
def list_whatsapp_broadcasts(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    items = db.query(BroadcastCampaign).order_by(BroadcastCampaign.id.desc()).all()
    return [_broadcast_out(c) for c in items]


@router.post("/broadcasts/preview")
def preview_whatsapp_broadcast(
    payload: BroadcastPreviewRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    return preview_broadcast(db, label=payload.label, template_id=payload.template_id)


@router.post("/broadcasts")
def create_whatsapp_broadcast(
    payload: BroadcastCreateRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    camp = create_broadcast(
        db,
        name=payload.name,
        label_filter=payload.label_filter,
        template_id=payload.template_id,
        params=payload.params,
        scheduled_at=payload.scheduled_at,
    )
    return _broadcast_out(camp)


@router.post("/broadcasts/{campaign_id}/send")
async def send_whatsapp_broadcast(
    campaign_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    camp = await send_broadcast(db, campaign_id, author=getattr(request.state, "author", ""))
    return _broadcast_out(camp)


class InteractiveButtonsRequest(BaseModel):
    body: str
    buttons: list[dict[str, str]]


class InteractiveListRequest(BaseModel):
    body: str
    button_label: str = "Ver opciones"
    rows: list[dict[str, str]]


@router.post("/conversations/{conv_id}/buttons")
async def send_whatsapp_buttons(
    conv_id: int,
    payload: InteractiveButtonsRequest,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    msg = await send_interactive_buttons(
        db, conv, body=payload.body, buttons=payload.buttons, author=getattr(request.state, "author", "")
    )
    return {"ok": True, "message_id": msg.id}


@router.post("/conversations/{conv_id}/list")
async def send_whatsapp_list(
    conv_id: int,
    payload: InteractiveListRequest,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    msg = await send_interactive_list(
        db,
        conv,
        body=payload.body,
        button_label=payload.button_label,
        rows=payload.rows,
        author=getattr(request.state, "author", ""),
    )
    return {"ok": True, "message_id": msg.id}


@router.post("/conversations/{conv_id}/catalog/{package_id}")
async def send_whatsapp_catalog_item(
    conv_id: int,
    package_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    msg = await send_catalog_package(
        db, conv, package_id=package_id, author=getattr(request.state, "author", "")
    )
    return {"ok": True, "message_id": msg.id}


@router.get("/link")
def get_whatsapp_link(
    phone: str = Query(...),
    text: str = Query(default=""),
    _: str = Depends(verify_admin_token),
):
    url = build_wa_link(phone, text)
    try:
        qr_svg = build_qr_svg(url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"url": url, "qr_svg": qr_svg}


@router.get("/qr.svg")
def get_whatsapp_qr_svg(
    phone: str = Query(...),
    text: str = Query(default=""),
    _: str = Depends(verify_admin_token),
):
    url = build_wa_link(phone, text)
    try:
        svg = build_qr_svg(url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return Response(content=svg, media_type="image/svg+xml")
