"""Envío de mensajes por WhatsApp Cloud API con reintentos y errores en lenguaje claro."""
import asyncio
from typing import Any

import httpx

from backend.config import settings

_TRANSIENT_STATUS = {429, 500, 502, 503, 504}
_ERROR_MESSAGES = {
    190: "La clave de WhatsApp venció; renuévala en Ajustes.",
    130429: "Demasiados mensajes seguidos; intenta en unos segundos.",
    131026: "El número no tiene WhatsApp o no puede recibir mensajes.",
    131030: "Número no autorizado en la lista de pruebas de Meta.",
    131047: "Pasaron más de 24 horas desde el último mensaje del cliente; usa una plantilla.",
    132000: "Faltan datos en la plantilla de WhatsApp.",
}


def _explain_meta_error(resp: httpx.Response) -> tuple[str, int | None]:
    try:
        err = (resp.json() or {}).get("error") or {}
    except Exception:
        return f"WhatsApp respondió con error {resp.status_code}.", None
    code = err.get("code")
    if code in _ERROR_MESSAGES:
        return _ERROR_MESSAGES[code], code
    if resp.status_code == 429:
        return _ERROR_MESSAGES[130429], code
    detail = err.get("message") or err.get("title") or f"Error {resp.status_code}"
    return f"WhatsApp rechazó el envío: {detail}", code


def _build_payload(
    to_phone: str,
    *,
    msg_type: str,
    text: str = "",
    media_url: str = "",
    caption: str = "",
    filename: str = "",
    location: dict[str, Any] | None = None,
    contacts: list[dict[str, Any]] | None = None,
    interactive: dict[str, Any] | None = None,
    template: dict[str, Any] | None = None,
    reaction: dict[str, Any] | None = None,
    reply_to: str = "",
) -> dict[str, Any]:
    payload: dict[str, Any] = {"messaging_product": "whatsapp", "to": to_phone, "type": msg_type}
    if reply_to:
        payload["context"] = {"message_id": reply_to}

    if msg_type == "text":
        payload["text"] = {"body": text}
    elif msg_type in ("image", "video", "audio", "document"):
        media_obj: dict[str, Any] = {"link": media_url}
        if caption and msg_type in ("image", "video", "document"):
            media_obj["caption"] = caption
        if filename and msg_type == "document":
            media_obj["filename"] = filename
        payload[msg_type] = media_obj
    elif msg_type == "location":
        payload["location"] = location or {}
    elif msg_type == "contacts":
        payload["contacts"] = contacts or []
    elif msg_type == "interactive":
        payload["interactive"] = interactive or {}
    elif msg_type == "template":
        payload["template"] = template or {}
    elif msg_type == "reaction":
        payload["reaction"] = reaction or {}
    return payload


async def _post_to_meta(payload: dict[str, Any], *, max_retries: int = 2, retry_delay: float = 0.25) -> dict[str, Any]:
    if not settings.WHATSAPP_ACCESS_TOKEN or not settings.WHATSAPP_PHONE_NUMBER_ID:
        return {"sent": False, "permanent": True, "attempts": 0, "reason": "Faltan credenciales de WhatsApp Cloud API en .env"}

    url = f"https://graph.facebook.com/v21.0/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
    headers = {
        "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }

    last_result: dict[str, Any] = {"sent": False, "permanent": False, "attempts": 0, "reason": "No se pudo conectar con WhatsApp."}
    async with httpx.AsyncClient(timeout=15.0) as client:
        for attempt in range(1, max_retries + 2):
            try:
                resp = await client.post(url, headers=headers, json=payload)
            except httpx.HTTPError as exc:
                last_result = {"sent": False, "permanent": False, "attempts": attempt, "reason": f"Error de red con WhatsApp: {exc}"}
                if attempt <= max_retries and retry_delay > 0:
                    await asyncio.sleep(retry_delay * attempt)
                continue

            if resp.is_success:
                data = resp.json() if resp.content else {}
                msg_id = ((data.get("messages") or [{}])[0]).get("id", "")
                return {"sent": True, "status_code": resp.status_code, "message_id": msg_id, "attempts": attempt, "body": resp.text}

            reason, code = _explain_meta_error(resp)
            transient = resp.status_code in _TRANSIENT_STATUS
            last_result = {
                "sent": False,
                "status_code": resp.status_code,
                "error_code": code,
                "permanent": not transient,
                "attempts": attempt,
                "reason": reason,
                "body": resp.text,
            }
            if not transient:
                return last_result
            if attempt <= max_retries and retry_delay > 0:
                await asyncio.sleep(retry_delay * attempt)

    return last_result


async def send_whatsapp_message(
    to_phone: str,
    *,
    msg_type: str = "text",
    text: str = "",
    media_url: str = "",
    caption: str = "",
    filename: str = "",
    location: dict[str, Any] | None = None,
    contacts: list[dict[str, Any]] | None = None,
    interactive: dict[str, Any] | None = None,
    template: dict[str, Any] | None = None,
    reaction: dict[str, Any] | None = None,
    reply_to: str = "",
    max_retries: int = 2,
    retry_delay: float = 0.25,
) -> dict[str, Any]:
    """Envía cualquier tipo de mensaje admitido por WhatsApp Cloud API con reintentos ante fallos temporales."""
    payload = _build_payload(
        to_phone,
        msg_type=msg_type,
        text=text,
        media_url=media_url,
        caption=caption,
        filename=filename,
        location=location,
        contacts=contacts,
        interactive=interactive,
        template=template,
        reaction=reaction,
        reply_to=reply_to,
    )
    return await _post_to_meta(payload, max_retries=max_retries, retry_delay=retry_delay)


async def send_whatsapp_text(
    to_phone: str,
    message: str,
    *,
    reply_to: str = "",
    max_retries: int = 2,
    retry_delay: float = 0.25,
) -> dict[str, Any]:
    """Envía un mensaje de texto por WhatsApp Cloud API."""
    return await send_whatsapp_message(
        to_phone,
        msg_type="text",
        text=message,
        reply_to=reply_to,
        max_retries=max_retries,
        retry_delay=retry_delay,
    )


async def mark_whatsapp_read(message_id: str) -> dict[str, Any]:
    """Marca un mensaje entrante de WhatsApp como leído."""
    if not message_id:
        return {"sent": False, "permanent": True, "reason": "Falta el id del mensaje."}
    return await _post_to_meta(
        {"messaging_product": "whatsapp", "status": "read", "message_id": message_id},
        max_retries=1,
        retry_delay=0.0,
    )
