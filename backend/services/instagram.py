import httpx
from backend.config import settings


async def send_instagram_text(recipient_id: str, message: str) -> dict:
    """Send a DM reply via Meta Instagram Messaging API if credentials are configured."""
    if not settings.INSTAGRAM_ACCESS_TOKEN:
        return {"sent": False, "reason": "Falta INSTAGRAM_ACCESS_TOKEN en .env"}
    if len(message.encode("utf-8")) > 1000:
        return {"sent": False, "reason": "El mensaje supera el límite de 1.000 bytes de Instagram"}

    account_segment = settings.INSTAGRAM_ACCOUNT_ID.strip() or "me"
    version = settings.META_GRAPH_API_VERSION.strip() or "v27.0"
    url = f"https://graph.facebook.com/{version}/{account_segment}/messages"
    headers = {
        "Authorization": f"Bearer {settings.INSTAGRAM_ACCESS_TOKEN.strip()}",
        "Content-Type": "application/json",
    }
    payload = {
        "recipient": {"id": recipient_id},
        "message": {"text": message},
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            return {"sent": resp.is_success, "status_code": resp.status_code, "body": resp.text}
    except httpx.HTTPError:
        return {"sent": False, "reason": "No se pudo conectar con la API de Instagram"}
