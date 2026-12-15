"""Salida real de un texto por WhatsApp o Instagram."""
import asyncio
import concurrent.futures

from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.models import Conversation
from backend.services.inbox import reaches_meta
from backend.services.instagram import send_instagram_text
from backend.services.whatsapp import send_whatsapp_text


async def deliver_text(conv: Conversation, text: str, *, db: Session | None = None) -> tuple[bool, bool]:
    """Devuelve (salió por WhatsApp, salió por Instagram). Los demás chats no salen a ningún lado."""
    if not reaches_meta(conv.channel, conv.session_key, conv.phone):
        return False, False
    whatsapp = conv.channel == "whatsapp"
    if db is not None:
        from backend.services.templates import window_status

        if window_status(db, conv)["requires_template"]:
            detail = (
                "La ventana de 24 horas se cerró. Usa una plantilla aprobada para escribir al cliente."
                if whatsapp
                else "Pasaron más de 24 horas desde el último mensaje en Instagram."
            )
            raise HTTPException(status_code=400, detail=detail)
    if whatsapp:
        result = await send_whatsapp_text(conv.phone, text)
    else:
        result = await send_instagram_text(conv.session_key.removeprefix("ig:"), text)
    if not result.get("sent"):
        app = "WhatsApp" if whatsapp else "Instagram"
        detail = result.get("reason") or f"{app} rechazó el mensaje ({result.get('status_code', 'sin respuesta')})"
        raise HTTPException(status_code=502, detail=detail)
    return whatsapp, not whatsapp


def deliver_notice(db: Session, conv: Conversation, text: str) -> tuple[bool, str]:
    """Envía un aviso automático desde código síncrono. Devuelve (salió, motivo si falló).

    Los chats que no pasan por Meta (web) cuentan como entregados: el texto queda en el chat.
    """
    if not reaches_meta(conv.channel, conv.session_key, conv.phone):
        return True, ""

    def _run() -> tuple[bool, bool]:
        return asyncio.run(deliver_text(conv, text, db=db))

    try:
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            _run()
        else:  # ya hay un bucle en este hilo: se envía desde otro hilo
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                pool.submit(_run).result()
    except HTTPException as exc:
        return False, str(exc.detail)
    except Exception as exc:  # red caída u otro fallo inesperado: se informa, no se oculta
        return False, f"No se pudo enviar: {exc}"
    return True, ""
