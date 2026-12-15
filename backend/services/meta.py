"""Comprobación de firma, parseo de mensajes y actualización de estados de Meta."""

import hashlib
import hmac
from typing import Any

from sqlalchemy.orm import Session

from backend.models import Message

_STATUS_MAP = {
    "sent": "enviado",
    "delivered": "entregado",
    "read": "leído",
    "failed": "fallido",
}
_STATUS_RANK = {"enviando": 0, "enviado": 1, "entregado": 2, "leído": 3}


def valid_meta_signature(raw_body: bytes, signature: str, app_secret: str) -> bool:
    """Sin clave secreta no se puede comprobar el origen, así que se rechaza."""
    secret = app_secret.strip()
    if not secret:
        return False
    expected = "sha256=" + hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(signature.encode("utf-8"), expected.encode("utf-8"))


def parse_whatsapp_message(msg: dict[str, Any]) -> tuple[str, str, dict[str, Any]] | None:
    """Extrae (texto_visible, kind, meta_extra) de un mensaje entrante de WhatsApp Cloud API."""
    msg_type = msg.get("type", "")
    if msg_type == "text":
        body = (msg.get("text") or {}).get("body", "").strip()
        return (body, "texto", {}) if body else None

    if msg_type == "image":
        info = msg.get("image") or {}
        caption = (info.get("caption") or "").strip()
        text = caption or "[El cliente envió una imagen o comprobante]"
        return text, "imagen", {"media_id": info.get("id", ""), "mime_type": info.get("mime_type", "")}

    if msg_type == "video":
        info = msg.get("video") or {}
        caption = (info.get("caption") or "").strip()
        text = f"[Video: {caption}]" if caption else "[El cliente envió un video]"
        return text, "video", {"media_id": info.get("id", ""), "mime_type": info.get("mime_type", "")}

    if msg_type == "audio":
        info = msg.get("audio") or {}
        return "[El cliente envió una nota de voz; pídele amablemente si puede escribirlo]", "audio", {
            "media_id": info.get("id", ""),
            "mime_type": info.get("mime_type", ""),
        }

    if msg_type == "document":
        info = msg.get("document") or {}
        filename = (info.get("filename") or "").strip()
        caption = (info.get("caption") or "").strip()
        label = f"[Documento: {filename}]" if filename else "[El cliente envió un documento]"
        text = f"{label} {caption}".strip()
        return text, "documento", {"media_id": info.get("id", ""), "filename": filename}

    if msg_type == "location":
        loc = msg.get("location") or {}
        name = (loc.get("name") or loc.get("address") or "Ubicación compartida").strip()
        lat, lon = loc.get("latitude"), loc.get("longitude")
        coords = f" ({lat}, {lon})" if lat is not None and lon is not None else ""
        return f"[Ubicación: {name}{coords}]", "ubicacion", {"location": loc}

    if msg_type == "contacts":
        contacts = msg.get("contacts") or []
        parts = []
        for c in contacts:
            cname = ((c.get("name") or {}).get("formatted_name") or "").strip()
            phones = [p.get("phone", "") for p in (c.get("phones") or []) if p.get("phone")]
            parts.append(" ".join(x for x in (cname, ", ".join(phones)) if x))
        summary = "; ".join(p for p in parts if p) or "Contacto compartido"
        return f"[Contacto: {summary}]", "contacto", {"contacts": contacts}

    if msg_type == "button":
        btn = msg.get("button") or {}
        text = (btn.get("text") or btn.get("payload") or "").strip()
        return (text, "texto", {"button_payload": btn.get("payload", "")}) if text else None

    if msg_type == "interactive":
        inter = msg.get("interactive") or {}
        reply = inter.get("button_reply") or inter.get("list_reply") or {}
        title = (reply.get("title") or reply.get("id") or "").strip()
        return (title, "texto", {"interactive_id": reply.get("id", "")}) if title else None

    return None


def apply_whatsapp_reaction(db: Session, msg: dict[str, Any]) -> bool:
    """Guarda o quita la reacción de WhatsApp sobre el mensaje referenciado."""
    react = msg.get("reaction") or {}
    target_ext_id = react.get("message_id", "")
    if not target_ext_id:
        return False
    target = db.query(Message).filter(Message.external_id == target_ext_id).first()
    if not target:
        return False
    meta = dict(target.meta or {})
    emoji = (react.get("emoji") or "").strip()
    if emoji:
        meta["reaction"] = emoji
    else:
        meta.pop("reaction", None)
    target.meta = meta
    db.commit()
    return True


def apply_whatsapp_status(db: Session, status_obj: dict[str, Any]) -> bool:
    """Actualiza el estado de entrega/lectura o fallo de un mensaje enviado."""
    ext_id = status_obj.get("id", "")
    raw_status = status_obj.get("status", "")
    mapped = _STATUS_MAP.get(raw_status)
    if not ext_id or not mapped:
        return False

    target = db.query(Message).filter(Message.external_id == ext_id).first()
    if not target:
        return False

    if mapped == "fallido":
        target.status = "fallido"
        errors = status_obj.get("errors") or []
        if errors:
            meta = dict(target.meta or {})
            meta["error"] = errors[0].get("title") or errors[0].get("message") or str(errors[0].get("code", ""))
            target.meta = meta
    else:
        cur_rank = _STATUS_RANK.get(target.status, -1)
        new_rank = _STATUS_RANK.get(mapped, -1)
        if new_rank > cur_rank:
            target.status = mapped

    db.commit()
    return True
