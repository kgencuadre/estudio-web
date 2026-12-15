import hashlib
import hmac

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.services.agent import process_chat_message
from backend.services.auth import verify_admin_token
from backend.services.instagram import send_instagram_text
from backend.services.message_buffer import buffer_and_dispatch_webhook
from backend.services.meta import apply_whatsapp_reaction, apply_whatsapp_status

router = APIRouter(prefix="/api/instagram", tags=["instagram"])


class InstagramSimRequest(BaseModel):
    username: str = "@cliente_ig"
    message: str


@router.get("/webhook")
def verify_instagram_webhook(
    hub_mode: str | None = Query(default=None, alias="hub.mode"),
    hub_verify_token: str | None = Query(default=None, alias="hub.verify_token"),
    hub_challenge: str | None = Query(default=None, alias="hub.challenge"),
):
    """Meta Instagram Messaging API webhook verification."""
    verify_token = settings.INSTAGRAM_VERIFY_TOKEN.strip()
    if verify_token and hub_mode == "subscribe" and hub_verify_token == verify_token:
        return PlainTextResponse(content=hub_challenge or "", status_code=200)
    raise HTTPException(status_code=403, detail="Token de verificación de Instagram inválido")


@router.post("/webhook")
async def receive_instagram_webhook(request: Request, db: Session = Depends(get_db)):
    """Receive incoming Instagram DMs from Meta Webhook and reply with AI."""
    app_secret = settings.INSTAGRAM_APP_SECRET.strip()
    if not app_secret:
        raise HTTPException(status_code=503, detail="Configura INSTAGRAM_APP_SECRET antes de activar el webhook")
    if not settings.INSTAGRAM_ACCESS_TOKEN.strip():
        raise HTTPException(status_code=503, detail="Configura el token de acceso de Instagram antes de activar el webhook")

    raw_body = await request.body()
    signature = request.headers.get("X-Hub-Signature-256", "")
    expected = "sha256=" + hmac.new(app_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not signature or not hmac.compare_digest(signature, expected):
        raise HTTPException(status_code=403, detail="Firma de webhook de Instagram inválida")

    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="JSON de webhook inválido") from exc

    if body.get("object") not in (None, "instagram"):
        return {"status": "ignored", "processed": 0}
    entries = body.get("entry", [])
    processed = 0
    sent = 0

    for entry in entries:
        for event in entry.get("messaging", []):
            if "reaction" in event:
                react = event.get("reaction") or {}
                emoji = react.get("emoji", "") if react.get("action", "react") != "unreact" else ""
                if apply_whatsapp_reaction(db, {"reaction": {"message_id": react.get("mid", ""), "emoji": emoji}}):
                    processed += 1
                continue

            if "delivery" in event:
                for mid in (event.get("delivery") or {}).get("mids") or []:
                    if apply_whatsapp_status(db, {"id": mid, "status": "delivered"}):
                        processed += 1
                continue

            if "read" in event:
                read_mid = (event.get("read") or {}).get("mid", "")
                if read_mid and apply_whatsapp_status(db, {"id": read_mid, "status": "read"}):
                    processed += 1
                continue

            msg = event.get("message", {})
            if msg.get("is_echo"):
                continue
            postback = event.get("postback") or {}
            text_body = (msg.get("text") or postback.get("title") or "").strip()
            if not text_body and msg.get("attachments"):
                kinds = {str(item.get("type", "")).lower() for item in msg["attachments"]}
                if "image" in kinds:
                    text_body = "[El cliente envió una imagen]"
                elif "audio" in kinds:
                    text_body = "[El cliente envió un audio]"
                elif "video" in kinds:
                    text_body = "[El cliente envió un video]"
                else:
                    text_body = "[El cliente compartió contenido multimedia]"
            sender_id = (event.get("sender", {}).get("id") or "").strip()
            if not sender_id or not text_body:
                continue

            ext_id = (msg.get("mid") or postback.get("mid") or "").strip()
            queued = await buffer_and_dispatch_webhook(
                channel="instagram",
                session_key=f"ig:{sender_id}",
                user_message=text_body,
                client_name=f"IG:{sender_id}",
                external_id=ext_id,
                send_reply=lambda r, to=sender_id: send_instagram_text(to, r),
            )
            if queued:
                processed += 1

    return {"status": "ok", "processed": processed, "sent": sent}


@router.post("/simulate")
def simulate_instagram_dm(
    payload: InstagramSimRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    """Local simulator in Admin panel to test Instagram DM AI sales conversations."""
    handle = payload.username.strip() or "@cliente_ig"
    reply, using_fallback = process_chat_message(
        db,
        channel="instagram",
        session_key=f"ig:sim:{handle}",
        user_message=payload.message.strip(),
        client_name=handle,
    )
    return {
        "username": handle,
        "reply": reply,
        "using_fallback": using_fallback,
    }
