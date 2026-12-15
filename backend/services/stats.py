"""Estadísticas reales del negocio: tiempos de respuesta, IA vs persona, conversión, ingresos y servicios."""
from collections import Counter
from datetime import timezone

from sqlalchemy.orm import Session

from backend.models import Appointment, Client, Conversation, Message


def _aware(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def compute_business_stats(db: Session) -> dict:
    convs = db.query(Conversation).filter(Conversation.blocked.is_(False)).all()
    total_chats = len(convs)
    won_chats = sum(1 for c in convs if c.sales_stage == "ganado")

    conv_ids = [c.id for c in convs]
    messages_by_conv: dict[int, list[Message]] = {cid: [] for cid in conv_ids}
    if conv_ids:
        for msg in (
            db.query(Message)
            .filter(Message.conversation_id.in_(conv_ids), Message.hidden.is_(False))
            .order_by(Message.id.asc())
            .all()
        ):
            messages_by_conv.setdefault(msg.conversation_id, []).append(msg)

    chats_by_ai = 0
    chats_by_human = 0
    response_deltas: list[float] = []

    for cid in conv_ids:
        msgs = messages_by_conv.get(cid, [])
        has_ai = any(m.role == "assistant" and (m.sender or "ia") in ("ia", "") for m in msgs)
        has_human = any(m.role == "assistant" and m.sender in ("human", "celular") for m in msgs)
        if has_ai:
            chats_by_ai += 1
        if has_human:
            chats_by_human += 1

        first_user_at = None
        for m in msgs:
            if m.role == "user" and first_user_at is None:
                first_user_at = _aware(m.created_at)
            elif m.role == "assistant" and first_user_at is not None:
                delta = (_aware(m.created_at) - first_user_at).total_seconds()
                if delta >= 0:
                    response_deltas.append(delta)
                break

    avg_response_seconds = round(sum(response_deltas) / len(response_deltas), 1) if response_deltas else 0.0
    conversion_rate = round((won_chats / total_chats) * 100, 1) if total_chats else 0.0

    clients = db.query(Client).all()
    total_revenue = round(sum(float(c.amount_paid or 0.0) for c in clients), 2)
    pending_revenue = round(sum(max(0.0, float(c.total_amount or 0.0) - float(c.amount_paid or 0.0)) for c in clients), 2)

    service_counts: Counter[str] = Counter()
    for c in clients:
        name = (c.package_name or "").strip()
        if name:
            service_counts[name] += 1
    for a in db.query(Appointment).filter(Appointment.status != "cancelada").all():
        name = (a.package_name or "").strip()
        if name:
            service_counts[name] += 1

    top_services = [{"name": name, "count": count} for name, count in service_counts.most_common(5)]

    return {
        "total_chats": total_chats,
        "chats_by_ai": chats_by_ai,
        "chats_by_human": chats_by_human,
        "won_chats": won_chats,
        "conversion_rate": conversion_rate,
        "avg_response_seconds": avg_response_seconds,
        "total_revenue": total_revenue,
        "pending_revenue": pending_revenue,
        "top_services": top_services,
    }
