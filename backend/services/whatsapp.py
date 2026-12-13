import httpx
from backend.config import settings


async def send_whatsapp_text(to_phone: str, message: str) -> dict:
    """Send a text message via Meta WhatsApp Cloud API if credentials are configured."""
    if not settings.WHATSAPP_ACCESS_TOKEN or not settings.WHATSAPP_PHONE_NUMBER_ID:
        return {"sent": False, "reason": "Faltan credenciales de WhatsApp Cloud API en .env"}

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
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        return {"sent": resp.is_success, "status_code": resp.status_code, "body": resp.text}
