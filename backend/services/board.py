"""Servicio del tablero visual de trabajo por columnas."""
from datetime import date, timedelta
import json
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from backend.models import Appointment, BoardCard, BoardColumn, BoardComment, BoardRule, BoardSubtask, Client, Conversation, Gallery, Order, Package, Photo, StaffUser
from backend.services import automations, catalog, modules, push_notifications, terms
from backend.services.auth import OWNER


def ensure_columns(db: Session) -> list[BoardColumn]:
    """Si el tablero está vacío y activo, crea las columnas iniciales del rubro actual."""
    existing = db.query(BoardColumn).order_by(BoardColumn.position, BoardColumn.id).all()
    if existing or not modules.enabled(db)["tablero"]:
        return existing
    rubro = terms.current(db)
    names = rubro.board_columns if rubro else []
    created = [BoardColumn(name=name, position=idx) for idx, name in enumerate(names)]
    if created:
        db.add_all(created)
        db.commit()
        for col in created:
            db.refresh(col)
    return created


def deadline_status(due_date: str) -> str:
    if not due_date:
        return ""
    try:
        target = date.fromisoformat(due_date[:10])
    except ValueError:
        return ""
    today = date.today()
    if target < today:
        return "vencida"
    if target == today:
        return "hoy"
    if target <= today + timedelta(days=3):
        return "proxima"
    return "ok"


def serialize_card(card: BoardCard, db: Session | None = None) -> dict:
    try:
        labels = json.loads(card.labels_json or "[]")
    except ValueError:
        labels = []
    subtasks = list(card.subtasks or [])
    comments = list(card.comments or [])

    client = db.get(Client, card.client_id) if (db and card.client_id) else None
    gallery = db.get(Gallery, card.gallery_id) if (db and card.gallery_id) else None
    appt = db.get(Appointment, card.appointment_id) if (db and card.appointment_id) else None
    order = db.get(Order, card.order_id) if (db and card.order_id) else None
    pkg = db.get(Package, card.package_id) if (db and card.package_id) else None

    balance = round(max((client.total_amount or 0) - (client.amount_paid or 0), 0), 2) if client else 0

    return {
        "id": card.id,
        "column_id": card.column_id,
        "position": card.position,
        "title": card.title,
        "description": card.description,
        "assigned_to": card.assigned_to,
        "priority": card.priority,
        "labels": labels,
        "due_date": card.due_date,
        "deadline_status": deadline_status(card.due_date),
        "client_id": card.client_id,
        "client_name": client.name if client else "",
        "balance": balance,
        "conversation_id": card.conversation_id,
        "appointment_id": card.appointment_id,
        "appointment_date": appt.date if appt else "",
        "order_id": card.order_id,
        "order_status": order.status if order else "",
        "gallery_id": card.gallery_id,
        "gallery_slug": gallery.slug if gallery else "",
        "gallery_title": gallery.title if gallery else "",
        "package_id": card.package_id,
        "package_name": pkg.name if pkg else "",
        "subtasks_done": sum(1 for s in subtasks if s.done),
        "subtasks_total": len(subtasks),
        "subtasks": [
            {"id": s.id, "title": s.title, "done": bool(s.done), "position": s.position}
            for s in sorted(subtasks, key=lambda x: (x.position, x.id))
        ],
        "comments_count": len(comments),
        "comments": [
            {
                "id": c.id,
                "author": c.author,
                "text": c.text,
                "attachment_url": c.attachment_url,
                "attachment_name": c.attachment_name,
                "created_at": c.created_at.isoformat() if c.created_at else "",
            }
            for c in sorted(comments, key=lambda x: (x.created_at, x.id))
        ],
        "questionnaires": __import__("backend.services.questionnaires", fromlist=["list_for_card"]).list_for_card(db, card),
    }


def _matches_filters(
    card_data: dict,
    assigned_to: str = "",
    label: str = "",
    priority: str = "",
    overdue: bool = False,
) -> bool:
    if assigned_to and card_data["assigned_to"].strip().casefold() != assigned_to.strip().casefold():
        return False
    if label:
        wanted = label.strip().casefold()
        if not any(lbl.strip().casefold() == wanted for lbl in card_data["labels"]):
            return False
    if priority and card_data["priority"] != priority:
        return False
    if overdue and card_data["deadline_status"] != "vencida":
        return False
    return True


def board_snapshot(
    db: Session,
    assigned_to: str = "",
    label: str = "",
    priority: str = "",
    overdue: bool = False,
) -> dict:
    ensure_columns(db)
    columns = (
        db.query(BoardColumn)
        .options(
            joinedload(BoardColumn.cards).joinedload(BoardCard.subtasks),
            joinedload(BoardColumn.cards).joinedload(BoardCard.comments),
        )
        .order_by(BoardColumn.position, BoardColumn.id)
        .all()
    )
    all_labels: set[str] = set()
    out_columns = []
    for col in columns:
        cards = []
        for card in sorted(col.cards, key=lambda c: (c.position, c.id)):
            data = serialize_card(card, db)
            all_labels.update(data["labels"])
            if _matches_filters(data, assigned_to=assigned_to, label=label, priority=priority, overdue=overdue):
                cards.append(data)
        out_columns.append({
            "id": col.id,
            "name": col.name,
            "color": col.color,
            "position": col.position,
            "cards": cards,
        })
    return {"columns": out_columns, "labels": sorted(all_labels)}


def board_deliveries(
    db: Session,
    scope: str = "week",
    assigned_to: str = "",
    label: str = "",
    priority: str = "",
    overdue: bool = False,
) -> dict:
    snapshot = board_snapshot(db, assigned_to=assigned_to, label=label, priority=priority, overdue=overdue)
    horizon_days = 7 if scope == "week" else 30
    limit_date = (date.today() + timedelta(days=horizon_days)).isoformat()
    cards = []
    counts_by_day: dict[str, int] = {}
    for col in snapshot["columns"]:
        for card in col["cards"]:
            due = card["due_date"][:10] if card["due_date"] else ""
            if not due or due > limit_date:
                continue
            cards.append({**card, "column_name": col["name"]})
            counts_by_day[due] = counts_by_day.get(due, 0) + 1
    cards.sort(key=lambda c: (c["due_date"], c["position"], c["id"]))
    overloaded = [{"date": day, "count": count} for day, count in sorted(counts_by_day.items()) if count >= 3]
    return {"cards": cards, "overloaded_days": overloaded, "scope": scope}


def board_options(db: Session) -> dict:
    clients = db.query(Client).order_by(Client.name).all()
    packages = db.query(Package).filter(Package.is_active == True).order_by(Package.id).all()
    out_clients = []
    for c in clients:
        conv = db.query(Conversation).filter(Conversation.client_id == c.id).order_by(Conversation.id.desc()).first()
        gal = db.query(Gallery).filter(Gallery.client_id == c.id).order_by(Gallery.id.desc()).first()
        out_clients.append({
            "id": c.id,
            "name": c.name,
            "balance": round(max((c.total_amount or 0) - (c.amount_paid or 0), 0), 2),
            "conversation_id": conv.id if conv else None,
            "gallery_id": gal.id if gal else None,
        })
    staff_names = [OWNER, *[u.name for u in db.query(StaffUser).order_by(StaffUser.name).all()]]
    galleries = db.query(Gallery).order_by(Gallery.id.desc()).all()
    return {
        "clients": out_clients,
        "packages": [{"id": p.id, "name": p.name} for p in packages],
        "galleries": [{"id": g.id, "title": g.title, "slug": g.slug, "client_id": g.client_id} for g in galleries],
        "staff": staff_names,
    }


def next_column_position(db: Session) -> int:
    top = db.query(func.max(BoardColumn.position)).scalar()
    return 0 if top is None else top + 1


def next_card_position(db: Session, column_id: int) -> int:
    top = db.query(func.max(BoardCard.position)).filter(BoardCard.column_id == column_id).scalar()
    return 0 if top is None else top + 1


def apply_package_template(db: Session, card: BoardCard) -> None:
    if not card.package_id:
        return
    pkg = db.get(Package, card.package_id)
    if not pkg:
        return
    tasks = catalog.get_checklist_template(pkg)
    if not tasks:
        return
    for idx, title in enumerate(tasks):
        db.add(BoardSubtask(card_id=card.id, title=title, done=False, position=idx))
    db.commit()
    db.refresh(card)


def _resolve_client_links(db: Session, client_id: int | None) -> tuple[int | None, int | None]:
    if not client_id:
        return None, None
    conv = db.query(Conversation).filter(Conversation.client_id == client_id).order_by(Conversation.id.desc()).first()
    gal = db.query(Gallery).filter(Gallery.client_id == client_id).order_by(Gallery.id.desc()).first()
    return (conv.id if conv else None), (gal.id if gal else None)


def ensure_card_for_appointment(db: Session, appt: Appointment) -> BoardCard | None:
    """Crea una tarjeta en la primera columna al confirmar una cita, sin duplicar."""
    if appt.is_personal or appt.status != "confirmada" or not modules.enabled(db)["tablero"]:
        return None
    existing = db.query(BoardCard).filter(BoardCard.appointment_id == appt.id).first()
    if existing:
        return existing
    columns = ensure_columns(db)
    if not columns:
        return None
    col_id = columns[0].id
    conv_id, gal_id = _resolve_client_links(db, appt.client_id)
    pkg = (
        db.query(Package).filter(Package.name.ilike(appt.package_name.strip())).first()
        if appt.package_name
        else None
    )
    title = (appt.title or appt.client_name or "Trabajo confirmado").strip()[:200]
    card = BoardCard(
        column_id=col_id,
        position=next_card_position(db, col_id),
        title=title,
        description=appt.notes or "",
        client_id=appt.client_id,
        conversation_id=conv_id,
        appointment_id=appt.id,
        gallery_id=gal_id,
        package_id=pkg.id if pkg else None,
        assigned_to=appt.assigned_to or "",
        due_date=appt.date or "",
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    apply_package_template(db, card)
    return card


def ensure_card_for_order(db: Session, order: Order) -> BoardCard | None:
    """Crea una tarjeta en la primera columna al confirmar un pedido, sin duplicar."""
    if order.status != "pedido" or not modules.enabled(db)["tablero"]:
        return None
    existing = db.query(BoardCard).filter(BoardCard.order_id == order.id).first()
    if existing:
        return existing
    columns = ensure_columns(db)
    if not columns:
        return None
    col_id = columns[0].id
    client = db.get(Client, order.client_id)
    conv_id, gal_id = _resolve_client_links(db, order.client_id)
    first_pkg_id = order.items[0].get("package_id") if order.items else None
    client_label = client.name if client else "Cliente"
    title = f"Pedido #{order.id} · {client_label}"[:200]
    card = BoardCard(
        column_id=col_id,
        position=next_card_position(db, col_id),
        title=title,
        description=order.notes or "",
        client_id=order.client_id,
        conversation_id=conv_id,
        order_id=order.id,
        gallery_id=gal_id,
        package_id=first_pkg_id,
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    apply_package_template(db, card)
    return card


def move_card(db: Session, card: BoardCard, target_column_id: int, position: int | None = None) -> BoardCard:
    source_column_id = card.column_id
    if source_column_id == target_column_id:
        siblings = (
            db.query(BoardCard)
            .filter(BoardCard.column_id == target_column_id, BoardCard.id != card.id)
            .order_by(BoardCard.position, BoardCard.id)
            .all()
        )
    else:
        old_siblings = (
            db.query(BoardCard)
            .filter(BoardCard.column_id == source_column_id, BoardCard.id != card.id)
            .order_by(BoardCard.position, BoardCard.id)
            .all()
        )
        for idx, item in enumerate(old_siblings):
            item.position = idx
        siblings = (
            db.query(BoardCard)
            .filter(BoardCard.column_id == target_column_id)
            .order_by(BoardCard.position, BoardCard.id)
            .all()
        )
        card.column_id = target_column_id

    insert_at = len(siblings) if position is None else max(0, min(position, len(siblings)))
    siblings.insert(insert_at, card)
    for idx, item in enumerate(siblings):
        item.position = idx
    db.commit()
    db.refresh(card)
    return card


def serialize_rule(rule: BoardRule) -> dict:
    return {
        "column_id": rule.column_id,
        "enabled": bool(rule.enabled),
        "notify_client": bool(rule.notify_client),
        "require_confirm": bool(rule.require_confirm),
        "client_message": rule.client_message,
        "notify_assignee": bool(rule.notify_assignee),
    }


def list_rules(db: Session) -> list[dict]:
    cols = ensure_columns(db)
    by_col = {r.column_id: r for r in db.query(BoardRule).all()}
    out = []
    for col in cols:
        rule = by_col.get(col.id)
        if rule:
            out.append({**serialize_rule(rule), "column_name": col.name})
        else:
            out.append({
                "column_id": col.id,
                "column_name": col.name,
                "enabled": False,
                "notify_client": False,
                "require_confirm": True,
                "client_message": "Hola {name}, tu trabajo «{title}» pasó a {column}.",
                "notify_assignee": False,
            })
    return out


def upsert_rule(
    db: Session,
    column_id: int,
    *,
    enabled: bool,
    notify_client: bool,
    require_confirm: bool,
    client_message: str,
    notify_assignee: bool,
) -> dict:
    rule = db.query(BoardRule).filter(BoardRule.column_id == column_id).first()
    if not rule:
        rule = BoardRule(column_id=column_id)
        db.add(rule)
    rule.enabled = enabled
    rule.notify_client = notify_client
    rule.require_confirm = require_confirm
    rule.client_message = client_message.strip() or "Hola {name}, tu trabajo «{title}» pasó a {column}."
    rule.notify_assignee = notify_assignee
    db.commit()
    db.refresh(rule)
    return serialize_rule(rule)


def _render_rule_message(template: str, *, name: str, title: str, column: str) -> str:
    return (
        template.replace("{name}", name or "Cliente")
        .replace("{title}", title)
        .replace("{column}", column)
    )


def run_column_rules(
    db: Session,
    card: BoardCard,
    target_column: BoardColumn,
    *,
    source_column_id: int,
    confirm_client: bool = False,
) -> dict:
    result = {"triggered": False, "client_notified": False, "push_sent": False, "needs_confirmation": False, "preview_message": ""}
    if source_column_id == target_column.id and not confirm_client:
        return result
    rule = db.query(BoardRule).filter(BoardRule.column_id == target_column.id).first()
    if not rule or not rule.enabled:
        return result
    if card.last_notified_column_id == target_column.id:
        return result

    client = db.get(Client, card.client_id) if card.client_id else None
    client_name = client.name if client else "Cliente"
    msg = _render_rule_message(rule.client_message, name=client_name, title=card.title, column=target_column.name)

    if rule.notify_client and rule.require_confirm and not confirm_client:
        result["needs_confirmation"] = True
        result["preview_message"] = msg
        return result

    if rule.notify_assignee and card.assigned_to:
        push_notifications.notify_admins(
            db,
            title=f"Trabajo en {target_column.name}",
            body=f"{card.assigned_to}: {card.title}",
            url="/admin?tab=tablero",
        )
        result["push_sent"] = True

    if rule.notify_client:
        sent, reason = automations.dispatch_board_notice(
            db,
            conversation_id=card.conversation_id,
            client_id=card.client_id,
            message=msg,
        )
        result["client_notified"] = sent
        if not sent:
            # Sin aviso real no se marca la columna como avisada: se puede reintentar al volver a moverla.
            result["notice_error"] = reason
            return result

    card.last_notified_column_id = target_column.id
    db.commit()
    result["triggered"] = True
    return result


def sync_gallery_favorites_to_board(db: Session, gallery: Gallery) -> list[BoardCard]:
    """Actualiza la nota de fotos seleccionadas en las tarjetas vinculadas a esta galería."""
    if not modules.enabled(db)["tablero"]:
        return []
    cards = db.query(BoardCard).filter(BoardCard.gallery_id == gallery.id).all()
    if not cards and gallery.client_id:
        cards = db.query(BoardCard).filter(BoardCard.client_id == gallery.client_id).all()
    if not cards:
        return []
    favs = (
        db.query(Photo)
        .filter(Photo.gallery_id == gallery.id, Photo.is_client_favorite.is_(True))
        .order_by(Photo.id)
        .all()
    )
    names = [(p.original_name or p.filename) for p in favs]
    text = f"Fotos seleccionadas ({len(names)}): {', '.join(names)}" if names else "Fotos seleccionadas (0): ninguna"
    for card in cards:
        existing = (
            db.query(BoardComment)
            .filter(BoardComment.card_id == card.id, BoardComment.text.like("Fotos seleccionadas%"))
            .order_by(BoardComment.id)
            .first()
        )
        if existing:
            existing.text = text
        else:
            db.add(BoardComment(card_id=card.id, author="Galería", text=text))
    db.commit()
    return cards


def sync_card_favorites(db: Session, card: BoardCard) -> BoardComment | None:
    gallery = db.get(Gallery, card.gallery_id) if card.gallery_id else None
    if gallery is None and card.client_id:
        gallery = db.query(Gallery).filter(Gallery.client_id == card.client_id).order_by(Gallery.id.desc()).first()
    if gallery is None:
        return None
    if card.gallery_id is None:
        card.gallery_id = gallery.id
        db.commit()
    sync_gallery_favorites_to_board(db, gallery)
    return (
        db.query(BoardComment)
        .filter(BoardComment.card_id == card.id, BoardComment.text.like("Fotos seleccionadas%"))
        .order_by(BoardComment.id)
        .first()
    )
