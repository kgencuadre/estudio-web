"""Salida real de un texto por WhatsApp o Instagram."""
from fastapi import HTTPException

from backend.models import Conversation
from backend.services.inbox import reaches_meta
from backend.services.instagram import send_instagram_text
from backend.services.whatsapp import send_whatsapp_text


async def deliver_text(conv: Conversation, text: str) -> tuple[bool, bool]:
    """Devuelve (salió por WhatsApp, salió por Instagram). Los demás chats no salen a ningún lado."""
    if not reaches_meta(conv.channel, conv.session_key, conv.phone):
        return False, False
    whatsapp = conv.channel == "whatsapp"
    if whatsapp:
        result = await send_whatsapp_text(conv.phone, text)
    else:
        result = await send_instagram_text(conv.session_key.removeprefix("ig:"), text)
    if not result.get("sent"):
        app = "WhatsApp" if whatsapp else "Instagram"
        detail = result.get("reason") or f"{app} rechazó el mensaje ({result.get('status_code', 'sin respuesta')})"
        raise HTTPException(status_code=502, detail=detail)
    return whatsapp, not whatsapp
