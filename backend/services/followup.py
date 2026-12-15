"""Seguimiento después del servicio: agradecer, pedir opinión y moderar antes de publicar."""
import json
import logging

from sqlalchemy.orm import Session

from backend.models import Client, ClientReview, Conversation, SiteSettings
from backend.services import business, handoff, inbox, push_notifications
from backend.services.delivery import deliver_notice

log = logging.getLogger(__name__)

AUTHOR = "Seguimiento"
BAD_RATING_MAX = 3


def send_thank_you_and_ask_review(
    db: Session,
    *,
    client_id: int | None = None,
    appointment_id: int | None = None,
    enabled: bool = True,
) -> bool:
    """Envía agradecimiento y pedido de opinión una sola vez por el canal del cliente."""
    if not enabled or (not client_id and not appointment_id):
        return False
    conv = None
    if client_id:
        conv = (
            db.query(Conversation)
            .filter(Conversation.client_id == client_id, Conversation.channel == "whatsapp", Conversation.blocked.is_(False))
            .order_by(Conversation.id.desc())
            .first()
        )
    if not conv:
        return False

    ext_id = f"followup:{appointment_id or client_id}"
    if inbox.already_sent(db, ext_id):
        return False

    cl = db.get(Client, client_id) if client_id else None
    name = (cl.name if cl else conv.contact_name) or "Hola"
    studio = business.profile(db).name
    text = (
        f"¡Muchas gracias por elegir {studio}, {name}! "
        "¿Cómo calificarías tu experiencia del 1 al 5 y qué te pareció la atención?"
    )
    delivered, reason = deliver_notice(db, conv, text)
    if not delivered:
        log.warning("Seguimiento %s no salió (chat %s): %s", ext_id, conv.id, reason)
        return False
    inbox.add_message(db, conv.id, role="assistant", content=text, external_id=ext_id, sender="auto", author=AUTHOR)
    db.commit()
    return True


def submit_review(
    db: Session,
    *,
    author: str,
    rating: int,
    comment: str = "",
    client_id: int | None = None,
    appointment_id: int | None = None,
) -> ClientReview:
    """Guarda una opinión en estado pendiente. Si la nota es baja, avisa al dueño."""
    review = ClientReview(
        client_id=client_id,
        appointment_id=appointment_id,
        author=author.strip(),
        rating=rating,
        comment=comment.strip(),
        status="pending",
    )
    db.add(review)
    db.commit()
    db.refresh(review)

    if rating <= BAD_RATING_MAX:
        push_notifications.notify_safely(
            push_notifications.notify_admins,
            db,
            title=f"Opinión baja ({rating}/5) · {review.author}",
            body=review.comment[:160] or "Sin comentario",
            url="/admin",
        )
        if client_id:
            conv = (
                db.query(Conversation)
                .filter(Conversation.client_id == client_id)
                .order_by(Conversation.id.desc())
                .first()
            )
            if conv:
                handoff.ask_help(db, conv, f"Opinión baja ({rating}/5): {review.comment}")
                db.commit()
    return review


def list_reviews(db: Session) -> list[ClientReview]:
    return db.query(ClientReview).order_by(ClientReview.id.desc()).all()


def approve_review(db: Session, review_id: int) -> ClientReview | None:
    review = db.get(ClientReview, review_id)
    if not review:
        return None
    review.status = "approved"

    site = db.get(SiteSettings, 1)
    if not site:
        site = SiteSettings(id=1)
        db.add(site)
    try:
        items = json.loads(site.testimonials_json or "[]")
    except (TypeError, ValueError):
        items = []
    entry = {"author": review.author, "text": review.comment}
    if entry not in items and review.comment:
        items.append(entry)
        site.testimonials_json = json.dumps(items, ensure_ascii=False)
    db.commit()
    db.refresh(review)
    return review


def reject_review(db: Session, review_id: int) -> ClientReview | None:
    review = db.get(ClientReview, review_id)
    if not review:
        return None
    review.status = "rejected"
    db.commit()
    db.refresh(review)
    return review
