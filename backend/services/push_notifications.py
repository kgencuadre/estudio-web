import json
import logging

from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import Conversation, PushSubscription

log = logging.getLogger(__name__)

# Sin plazo (ttl 0) el servicio descarta el aviso si el teléfono está en reposo.
PUSH_TTL_SECONDS = 24 * 60 * 60


def notify_admins(db: Session, *, title: str, body: str, url: str = "/admin?tab=dashboard") -> dict[str, int | bool]:
    """Send a web push to subscriptions created from authenticated admin sessions."""
    if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
        return {"configured": False, "subscriptions": 0, "delivered": 0, "failed": 0}
    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        log.warning("Push notifications require pywebpush")
        return {"configured": True, "available": False, "subscriptions": 0, "delivered": 0, "failed": 0}

    subscriptions = db.query(PushSubscription).all()
    from py_vapid import Vapid

    private_key = settings.VAPID_PRIVATE_KEY.replace("\\n", "\n").strip()
    try:
        vapid_key = (
            Vapid.from_pem(private_key.encode("utf-8"))
            if "-----BEGIN" in private_key
            else Vapid.from_string(private_key)
        )
    except Exception:
        log.exception("Invalid VAPID private key")
        return {
            "configured": True,
            "available": True,
            "valid": False,
            "subscriptions": len(subscriptions),
            "delivered": 0,
            "failed": 0,
        }

    stale = []
    delivered = 0
    failed = 0
    for sub in subscriptions:
        try:
            webpush(
                subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=json.dumps({"title": title, "body": body, "url": url}),
                vapid_private_key=vapid_key,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                timeout=5,
                ttl=PUSH_TTL_SECONDS,
                headers={"Urgency": "high"},
            )
            delivered += 1
        except WebPushException as exc:
            if getattr(getattr(exc, "response", None), "status_code", None) in (404, 410):
                stale.append(sub)
            else:
                failed += 1
                log.warning("Push delivery failed: %s", exc)
        except Exception:
            failed += 1
            log.exception("Push delivery failed")
    for sub in stale:
        db.delete(sub)
    if stale:
        db.commit()
    return {
        "configured": True,
        "available": True,
        "valid": True,
        "subscriptions": len(subscriptions),
        "delivered": delivered,
        "failed": failed,
    }


def notify_incoming_chat(db: Session, conversation: Conversation, message: str = "") -> dict[str, int | bool]:
    preview = " ".join((message or "").split())
    if len(preview) > 110:
        preview = preview[:107].rstrip() + "…"
    return notify_admins(
        db,
        title=f"Nuevo mensaje · {conversation.contact_name or conversation.channel.title()}",
        body=preview or f"Tienes un mensaje nuevo por {conversation.channel}.",
        url=f"/admin?conversation={conversation.id}",
    )


def notify_safely(send, *args, **kwargs) -> None:
    """Un aviso que falla nunca debe hacer perder el mensaje o la reserva."""
    try:
        send(*args, **kwargs)
    except Exception:
        log.exception("No se pudo enviar el aviso")
