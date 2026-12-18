"""Registro de eventos para la app Mensajero (API v1, `01 §E`).

Cada cambio de la bandeja (mensaje nuevo, estado, oculto, chat actualizado, leído, borrado)
deja una fila en `app_events` dentro de la MISMA transacción que lo causó: si se deshace,
no queda evento. Se guardan los últimos `KEEP_EVENTS`; `seq` solo crece.

Límites conocidos: los borrados o cambios en bloque (`query.update/delete`) no pasan por el
ORM y no generan evento; con varios procesos escribiendo a la vez en PostgreSQL un `seq`
mayor podría confirmarse antes que uno menor (el servidor corre en un solo proceso).
"""
import logging
from datetime import timezone

from sqlalchemy import delete, func, inspect, text
from sqlalchemy.orm import Session

from backend.models import AppEvent, Conversation, Message, utcnow

KEEP_EVENTS = 10_000
MAX_SEQ = 2**62  # tope de `seq` que se acepta de fuera: más no cabe en la base
_ORDER_LOCK = 7_002_031  # PostgreSQL: un solo escritor de eventos a la vez para que `seq` confirme en orden
logger = logging.getLogger(__name__)
_PENDING = "app_events_pending"
_LAST_WRITTEN = "app_events_last_written"
_READ_FIELDS = {"last_read_id"}


def as_event(row: AppEvent) -> dict:
    """La fila como la ve la app: `{seq, type, at, data}`."""
    at = row.at if row.at.tzinfo else row.at.replace(tzinfo=timezone.utc)
    return {"seq": row.seq, "type": row.type, "at": at.isoformat(), "data": row.data}


def _changed(obj, *names: str) -> set[str]:
    state = inspect(obj)
    return {n for n in names if state.attrs[n].history.has_changes()}


def _changed_columns(obj) -> set[str]:
    state = inspect(obj)
    return {attr.key for attr in state.mapper.column_attrs if state.attrs[attr.key].history.has_changes()}


def collect(session: Session) -> None:
    """Tras cada flush: apunta qué cambió (con el estado final se arma el evento al confirmar)."""
    pending = session.info.setdefault(_PENDING, {
        "new_conv": [], "new_msg": [], "status": [], "hidden": [], "conv": [], "read": [], "deleted": [],
    })
    for item in session.new:
        if isinstance(item, Conversation):
            pending["new_conv"].append(item)
        elif isinstance(item, Message) and not item.hidden:
            pending["new_msg"].append(item)
    for item in session.dirty:
        if isinstance(item, Message):
            if "status" in _changed(item, "status"):
                pending["status"].append(item)
            if "hidden" in _changed(item, "hidden"):
                pending["hidden"].append(item)
        elif isinstance(item, Conversation):
            columns = _changed_columns(item)
            if columns & _READ_FIELDS:
                pending["read"].append(item)
            if columns - _READ_FIELDS - {"updated_at"} or ("updated_at" in columns and not columns & _READ_FIELDS):
                pending["conv"].append(item)
    pending["deleted"].extend(i.id for i in session.deleted if isinstance(i, Conversation))


def discard(session: Session) -> None:
    session.info.pop(_PENDING, None)
    session.info.pop(_LAST_WRITTEN, None)


def _unique(items: list) -> list:
    seen: set[int] = set()
    return [i for i in items if not (id(i) in seen or seen.add(id(i)))]


def _conversation_data(db: Session, conv: Conversation) -> dict:
    from backend.routers.inbox import conversation_out  # import tardío: el router importa este módulo
    from backend.services.organize import unread_counts
    total = db.query(func.count(Message.id)).filter(
        Message.conversation_id == conv.id, Message.hidden.is_not(True)).scalar() or 0
    unread = unread_counts(db, [conv.id]).get(conv.id, 0)
    out = conversation_out(conv, messages=[], total=total, unread=unread, db=db)
    return {"conversation": out.model_dump(mode="json", exclude={"messages"})}


def _message_data(msg: Message) -> dict:
    from backend.schemas import MessageOut
    return {"conversation_id": msg.conversation_id, "message": MessageOut.model_validate(msg).model_dump(mode="json")}


def _build(db: Session, pending: dict) -> list[tuple[str, int, dict]]:
    deleted = set(pending["deleted"])
    alive = lambda items: [i for i in _unique(items) if i.conversation_id not in deleted]  # noqa: E731
    events: list[tuple[str, int, dict]] = []
    announced: set[int] = set()
    for conv in _unique(pending["new_conv"]):
        if conv.id not in deleted:
            announced.add(conv.id)
            events.append(("conversation.update", conv.id, _conversation_data(db, conv)))
    for msg in alive(pending["new_msg"]):
        events.append(("message.new", msg.conversation_id, _message_data(msg)))
    for msg in alive(pending["status"]):
        events.append(("message.status", msg.conversation_id,
                       {"conversation_id": msg.conversation_id, "message_id": msg.id, "status": msg.status}))
    for msg in alive(pending["hidden"]):
        events.append(("message.hidden", msg.conversation_id,
                       {"conversation_id": msg.conversation_id, "message_id": msg.id, "hidden": bool(msg.hidden)}))
    touched = [m.conversation_id for m in alive(pending["new_msg"])] 
    for conv in _unique(pending["conv"]):
        touched.append(conv.id)
    for conv_id in dict.fromkeys(touched):
        if conv_id in announced or conv_id in deleted:
            continue
        conv = db.get(Conversation, conv_id)
        if conv is not None:
            events.append(("conversation.update", conv_id, _conversation_data(db, conv)))
    from backend.services.organize import unread_counts
    for conv in _unique(pending["read"]):
        if conv.id not in deleted:
            events.append(("conversation.read", conv.id, {
                "conversation_id": conv.id, "last_read_id": conv.last_read_id,
                "unread": unread_counts(db, [conv.id]).get(conv.id, 0)}))
    for conv_id in dict.fromkeys(pending["deleted"]):
        events.append(("conversation.delete", conv_id, {"conversation_id": conv_id}))
    return events


def write_pending(session: Session) -> None:
    """Antes de confirmar: convierte lo apuntado en filas de `app_events` (misma transacción)."""
    session.flush()  # asienta los últimos cambios para que `collect` los vea
    pending = session.info.pop(_PENDING, None)
    if not pending:
        return
    try:
        events = _build(session, pending)
    except Exception:  # un evento que no se arma no debe tumbar el cambio real
        logger.exception("No se pudieron armar los eventos de la app; el cambio se guarda igual")
        events = []
    deleted = list(dict.fromkeys(pending["deleted"]))
    if deleted:  # al borrar un chat no debe quedar su texto en el registro
        session.execute(delete(AppEvent).where(AppEvent.conversation_id.in_(deleted)))
    now = utcnow()
    rows = [AppEvent(type=t, conversation_id=c, data=d, at=now) for t, c, d in events]
    if not rows:
        return
    if session.get_bind().dialect.name == "postgresql":
        session.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _ORDER_LOCK})
    session.add_all(rows)
    session.flush()
    session.info[_LAST_WRITTEN] = rows[-1].seq
    session.execute(delete(AppEvent).where(AppEvent.seq <= rows[-1].seq - KEEP_EVENTS))


_latest = 0  # último seq confirmado en este proceso: lo mira el WebSocket sin tocar la base


def latest_seq() -> int:
    return _latest


def published(session: Session) -> None:
    """Tras confirmar: avisa a quien espera que hay eventos nuevos."""
    global _latest
    seq = session.info.pop(_LAST_WRITTEN, 0)
    if seq > _latest:
        _latest = seq


MAX_SINCE = 1000


def since(db: Session, seq: int) -> dict:
    """Lo que la app se perdió: hasta `MAX_SINCE` eventos, o `reset` si lo pedido ya no se guarda."""
    low, high = db.query(func.min(AppEvent.seq), func.max(AppEvent.seq)).one()
    if seq > (high or 0) or (high is not None and seq < low - 1):
        return {"events": [], "reset": True}
    rows = db.query(AppEvent).filter(AppEvent.seq > seq).order_by(AppEvent.seq).limit(MAX_SINCE).all()
    return {"events": [as_event(row) for row in rows], "reset": False}
