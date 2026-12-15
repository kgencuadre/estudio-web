"""Difusiones con permiso: listas por etiqueta, baja automática, costo y resultados (P087)."""
import json
import logging
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.models import BroadcastCampaign, Client, Conversation, WhatsAppOptOut, WhatsAppTemplate
from backend.services.inbox import reaches_meta
from backend.services.templates import send_template_to_conversation

log = logging.getLogger(__name__)
OPT_OUT_WORDS = {"baja", "salir", "stop", "no mas", "no más"}
_COST_PER_MSG_USD = {"MARKETING": 0.06, "UTILITY": 0.02, "AUTHENTICATION": 0.02}


def handle_opt_out_keyword(db: Session, phone: str, text: str) -> bool:
    """Si el mensaje es una palabra de baja, registra el teléfono para excluirlo de difusiones."""
    clean_phone = phone.strip()
    clean_text = text.strip().lower()
    if not clean_phone or clean_text not in OPT_OUT_WORDS:
        return False
    tail = _phone_tail(clean_phone)
    exists = any(_phone_tail(row.phone) == tail for row in db.query(WhatsAppOptOut).all())
    if not exists:
        db.add(WhatsAppOptOut(phone=clean_phone, reason=clean_text))
        db.commit()
    return True


def _phone_tail(phone: str) -> str:
    """Últimos 8 dígitos: mismo criterio para bajas, clientes y conversaciones."""
    return "".join(ch for ch in (phone or "") if ch.isdigit())[-8:]


def _parse_labels(raw: str | None) -> list[str]:
    try:
        items = json.loads(raw or "[]")
        return [str(x).strip().lower() for x in items]
    except (json.JSONDecodeError, TypeError):
        return []


def audience_for_label(db: Session, label: str = "") -> tuple[list[Conversation], int]:
    """Devuelve conversaciones elegibles de WhatsApp y cuántas se saltaron por baja."""
    target = label.strip().lower()
    opted_out = {tail for tail in (_phone_tail(row.phone) for row in db.query(WhatsAppOptOut).all()) if tail}
    convs = (
        db.query(Conversation)
        .filter(Conversation.channel == "whatsapp", Conversation.blocked.is_not(True))
        .all()
    )
    consenting = {cid for (cid,) in db.query(Client.id).filter(Client.marketing_opt_in.is_(True)).all()}
    eligible: list[Conversation] = []
    skipped = 0
    for c in convs:
        if not reaches_meta(c.channel, c.session_key, c.phone):
            continue
        if target and target not in _parse_labels(c.labels_json):
            continue
        # Solo reciben difusiones quienes dieron su consentimiento y no se han dado de baja.
        if c.client_id not in consenting or _phone_tail(c.phone) in opted_out:
            skipped += 1
            continue
        eligible.append(c)
    return eligible, skipped


def estimate_cost_usd(count: int, category: str = "MARKETING") -> float:
    rate = _COST_PER_MSG_USD.get(category.upper(), 0.05)
    return round(count * rate, 4)


def preview_broadcast(db: Session, *, label: str = "", template_id: int) -> dict[str, Any]:
    tpl = db.query(WhatsAppTemplate).filter(WhatsAppTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    eligible, skipped = audience_for_label(db, label)
    return {
        "eligible_count": len(eligible),
        "skipped_opt_out": skipped,
        "estimated_cost_usd": estimate_cost_usd(len(eligible), tpl.category),
    }


def create_broadcast(
    db: Session,
    *,
    name: str,
    label_filter: str = "",
    template_id: int,
    params: list[str] | None = None,
    scheduled_at: str = "",
) -> BroadcastCampaign:
    prev = preview_broadcast(db, label=label_filter, template_id=template_id)
    camp = BroadcastCampaign(
        name=name.strip() or "Difusión",
        label_filter=label_filter.strip(),
        template_id=template_id,
        params_json=json.dumps([str(p) for p in (params or [])]),
        scheduled_at=scheduled_at.strip(),
        status="programada" if scheduled_at.strip() else "borrador",
        estimated_cost_usd=prev["estimated_cost_usd"],
        skipped_opt_out=prev["skipped_opt_out"],
    )
    db.add(camp)
    db.commit()
    db.refresh(camp)
    return camp


async def send_broadcast(db: Session, campaign_id: int, *, author: str = "") -> BroadcastCampaign:
    camp = db.query(BroadcastCampaign).filter(BroadcastCampaign.id == campaign_id).first()
    if not camp:
        raise HTTPException(status_code=404, detail="Difusión no encontrada.")
    if camp.status in ("enviada", "enviando"):
        raise HTTPException(status_code=409, detail="Esta difusión ya fue enviada o se está enviando.")
    tpl = db.query(WhatsAppTemplate).filter(WhatsAppTemplate.id == camp.template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    if tpl.status != "APPROVED":
        raise HTTPException(status_code=400, detail="Solo se pueden enviar plantillas aprobadas.")

    # Reserva atómica: si dos clics llegan a la vez, solo uno cambia el estado y envía.
    claimed = (
        db.query(BroadcastCampaign)
        .filter(BroadcastCampaign.id == campaign_id, BroadcastCampaign.status.in_(("borrador", "programada")))
        .update({BroadcastCampaign.status: "enviando"}, synchronize_session=False)
    )
    db.commit()
    if not claimed:
        raise HTTPException(status_code=409, detail="Esta difusión ya fue enviada o se está enviando.")
    db.refresh(camp)

    eligible, skipped = audience_for_label(db, camp.label_filter)
    params = json.loads(camp.params_json or "[]")
    sent = 0
    failed = 0
    for conv in eligible:
        try:
            await send_template_to_conversation(
                db,
                conv,
                template_id=camp.template_id,
                params=params,
                author=author,
            )
            sent += 1
        except HTTPException:
            failed += 1
        except Exception:  # un fallo inesperado no debe cortar el envío al resto
            log.exception("Difusión %s: falló el envío al chat %s", campaign_id, conv.id)
            db.rollback()
            failed += 1
    camp.sent_count = sent
    camp.failed_count = failed
    camp.skipped_opt_out = skipped
    camp.status = "fallida" if sent == 0 and failed > 0 else "enviada"
    db.commit()
    db.refresh(camp)
    return camp
