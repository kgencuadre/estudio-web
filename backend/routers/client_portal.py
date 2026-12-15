"""Área del cliente: su sesión, sus citas, pagos y galerías, y la recuperación de la clave."""
import hashlib
import hmac
import logging
import time

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.services import modules, terms
from backend.services import business
from backend.config import settings
from backend.database import SessionLocal, get_db
from backend.models import (
    Appointment,
    BoardCard,
    Client,
    ClientPortalAccount,
    Contract,
    Gallery,
    Order,
    Payment,
    QuestionnaireResponse,
    SiteSettings,
)
from backend.routers.public import _photo_to_out
from backend.services.password import hash_password as _hash
from backend.services.galleries import is_gallery_expired, is_payment_locked, selection_summary
from backend.services.receipts import money, render_receipt
from backend.services.mailer import get_or_create_email_config, send_email_smtp
from backend.services.rate_limit import check_rate_limit

router = APIRouter(prefix="/api/client-portal", tags=["client-portal"])
logger = logging.getLogger(__name__)

SESSION_SECONDS = 60 * 60 * 24 * 14
RECOVERY_SECONDS = 60 * 60
RECOVERY_SENT = "Si ese correo tiene acceso, te llegará un enlace para elegir una contraseña nueva. Vale por una hora."
RECOVERY_OFF = "La recuperación por correo no está activada. Escribe {al|a la negocio} para recibir una contraseña nueva."
BAD_LINK = "Este enlace venció o ya se usó. Pide uno nuevo."


class LoginIn(BaseModel):
    email: str = Field(max_length=180)
    password: str = Field(max_length=128)


class RecoverIn(BaseModel):
    email: str = Field(max_length=180)


class ResetIn(BaseModel):
    token: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=128)


def _sign(purpose: str, account: ClientPortalAccount, expires: int) -> str:
    # La firma depende de la clave guardada: al cambiarla, sesiones y enlaces viejos dejan de servir.
    data = f"{purpose}:{account.id}:{expires}:{account.password_hash}"
    return hmac.new(settings.ADMIN_SECRET.encode(), data.encode(), hashlib.sha256).hexdigest()


def _token(purpose: str, account: ClientPortalAccount, seconds: int) -> str:
    expires = int(time.time()) + seconds
    return f"{account.id}:{expires}:{_sign(purpose, account, expires)}"


def _verify(purpose: str, token: str, db: Session) -> ClientPortalAccount | None:
    try:
        account_id, expires, signature = token.split(":")
        account_id, expires = int(account_id), int(expires)
    except ValueError:
        return None
    account = db.get(ClientPortalAccount, account_id) if expires >= time.time() else None
    if account is None or not hmac.compare_digest(signature.encode(), _sign(purpose, account, expires).encode()):
        return None
    return account


def _account(authorization: str | None, db: Session) -> ClientPortalAccount:
    account = _verify("client", (authorization or "").removeprefix("Bearer "), db)
    if account is None:
        raise HTTPException(status_code=401, detail="Inicia sesión para continuar")
    return account


def _by_email(db: Session, email: str) -> ClientPortalAccount | None:
    return db.query(ClientPortalAccount).filter(ClientPortalAccount.email == email.strip().lower()).first()


@router.post("/login")
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "client_login", max_requests=5, window_seconds=300)
    account = _by_email(db, payload.email)
    if account:
        salt = account.password_hash.split("$", 1)[0]
        if hmac.compare_digest(_hash(payload.password, salt), account.password_hash):
            return {"token": _token("client", account, SESSION_SECONDS), "name": account.client.name}
    raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")


def _can_send_mail(db: Session) -> bool:
    cfg = get_or_create_email_config(db)
    has_key = bool(cfg.app_password.strip() or cfg.gmail_refresh_token)
    # El enlace sale de una dirección fija: la que venga en la petición se puede falsificar.
    return bool(settings.PUBLIC_URL.strip() and cfg.sender_email.strip() and has_key)


def _send_recovery(account_id: int) -> None:
    with SessionLocal() as db:
        account = db.get(ClientPortalAccount, account_id)
        if account is None:
            return
        link = f"{settings.PUBLIC_URL.strip().rstrip('/')}/cliente#restablecer={_token('reset', account, RECOVERY_SECONDS)}"
        body = (f"Hola {account.client.name}:\n\nPara elegir una contraseña nueva abre este enlace (vale por una hora):\n\n"
                "{link}\n\nSi no lo pediste, ignora este mensaje: tu contraseña sigue igual.")
        try:
            send_email_smtp(
                db, to_email=account.email, to_name=account.client.name, client_id=account.client_id,
                subject="Elige una contraseña nueva", body=body.replace("{link}", link),
                log_body=body.replace("{link}", "(enlace oculto)"), template_used="portal_recovery",
            )
        except RuntimeError:
            logger.warning("No se pudo enviar el enlace de recuperación de la cuenta %s", account_id, exc_info=True)


@router.post("/recover")
def recover(payload: RecoverIn, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    check_rate_limit(request, "client_recover", max_requests=3, window_seconds=300)
    if not _can_send_mail(db):
        raise HTTPException(status_code=503, detail=terms.fill(RECOVERY_OFF))
    account = _by_email(db, payload.email)
    if account:
        # Después de responder: así la demora no delata qué correos existen.
        tasks.add_task(_send_recovery, account.id)
    return {"detail": RECOVERY_SENT}


@router.post("/reset")
def reset(payload: ResetIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "client_reset", max_requests=5, window_seconds=300)
    account = _verify("reset", payload.token, db)
    if account is None:
        raise HTTPException(status_code=400, detail=BAD_LINK)
    account.password_hash = _hash(payload.password)
    db.commit()
    return {"detail": "Contraseña actualizada. Ya puedes iniciar sesión."}


def _payment(client: Client) -> dict:
    total, paid = client.total_amount or 0, client.amount_paid or 0
    # Un total 0 significa «sin total definido»: no hay saldo que calcular.
    return {
        "total": total, "paid": paid,
        "balance": max(total - paid, 0) if total else 0,
        "credit": max(paid - total, 0) if total else 0,
    }


def _appointments(db: Session, client_id: int) -> list[dict]:
    rows = (db.query(Appointment)
            .filter(Appointment.client_id == client_id, Appointment.is_personal.is_(False))
            .order_by(Appointment.date, Appointment.time))
    return [{"id": a.id, "title": a.title, "date": a.date, "time": a.time,
             "location": a.location, "package_name": a.package_name, "status": a.status} for a in rows]


def _galleries(db: Session, client_id: int) -> list[dict]:
    rows = (db.query(Gallery)
            .filter(Gallery.client_id == client_id, Gallery.is_public.is_(True))
            .order_by(Gallery.id.desc()))
    out = []
    for g in rows:
        if is_gallery_expired(g):
            continue
        sel = selection_summary(g)
        out.append({
            "id": g.id,
            "slug": g.slug,
            "title": g.title,
            "event_date": g.event_date,
            "photo_count": len(g.photos),
            "cover_url": _photo_to_out(g.photos[0]).url if g.photos else None,
            "payment_locked": is_payment_locked(g),
            "selected_count": sel["selected_count"],
            "included_favorites": sel["included_favorites"],
        })
    return out


def _work_status(db: Session, client_id: int) -> list[dict]:
    cards = (
        db.query(BoardCard)
        .filter(BoardCard.client_id == client_id)
        .order_by(BoardCard.id.desc())
        .all()
    )
    return [
        {
            "id": card.id,
            "title": card.title,
            "stage": card.column.name if card.column else "En proceso",
            "due_date": card.due_date,
            "subtasks_done": sum(1 for s in card.subtasks if s.done),
            "subtasks_total": len(card.subtasks),
        }
        for card in cards
    ]


def _contracts(db: Session, client_id: int) -> list[dict]:
    rows = (
        db.query(Contract)
        .filter(Contract.client_id == client_id, Contract.status != "borrador")
        .order_by(Contract.id.desc())
        .all()
    )
    return [
        {
            "id": c.id,
            "title": c.title,
            "status": c.status,
            "token": c.token,
            "amount": c.amount,
            "signed_at": c.signed_at,
            "sign_url": f"/contrato/{c.token}",
            "pdf_url": f"/api/contracts/{c.token}/pdf" if c.status == "firmado" else "",
        }
        for c in rows
    ]


def _questionnaires(db: Session, client_id: int) -> list[dict]:
    rows = (
        db.query(QuestionnaireResponse)
        .filter(QuestionnaireResponse.client_id == client_id)
        .order_by(QuestionnaireResponse.id.desc())
        .all()
    )
    return [
        {
            "id": q.id,
            "title": q.title,
            "status": q.status,
            "token": q.token,
            "submitted_at": q.submitted_at,
            "url": f"/cuestionario/{q.token}",
        }
        for q in rows
    ]


def _quotes(db: Session, client_id: int) -> list[dict]:
    rows = db.query(Order).filter(Order.client_id == client_id).order_by(Order.id.desc()).all()
    return [
        {
            "id": o.id,
            "status": o.status,
            "total": o.total,
            "created_at": o.created_at,
            "quote_url": f"/cotizacion/{o.public_token}" if o.public_token else "",
        }
        for o in rows
    ]


def _receipts(db: Session, client_id: int) -> list[dict]:
    rows = (
        db.query(Payment)
        .filter(Payment.client_id == client_id)
        .order_by(Payment.paid_on.desc(), Payment.id.desc())
        .all()
    )
    return [
        {
            "id": p.id,
            "amount": p.amount,
            "paid_on": p.paid_on,
            "method": p.method,
            "receipt_url": f"/api/client-portal/payments/{p.id}/receipt",
        }
        for p in rows
    ]


@router.get("/overview")
def overview(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    account = _account(authorization, db)
    on = modules.enabled(db)
    return {
        "name": account.client.name,
        "currency": business.profile(db).currency,
        "payment": _payment(account.client),
        "receipts": _receipts(db, account.client_id),
        "appointments": _appointments(db, account.client_id) if on["agenda"] else [],
        "galleries": _galleries(db, account.client_id) if on["galerias"] else [],
        "work_status": _work_status(db, account.client_id) if on["tablero"] else [],
        "contracts": _contracts(db, account.client_id),
        "questionnaires": _questionnaires(db, account.client_id),
        "quotes": _quotes(db, account.client_id) if on["pedidos"] else [],
    }


@router.get("/payments/{payment_id}/receipt")
def client_payment_receipt(
    payment_id: int,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    account = _account(authorization, db)
    payment = db.get(Payment, payment_id)
    if payment is None or payment.client_id != account.client_id:
        raise HTTPException(status_code=404, detail="Comprobante no encontrado")
    client = account.client
    profile = business.profile(db)
    currency = profile.currency or "$"
    later = sum(p.amount for p in client.payments if p.id > payment.id)
    paid = (client.amount_paid or 0) - later
    total = client.total_amount or 0
    rows = [
        ("Cliente", client.name[:30]),
        ("Servicio", (client.package_name or "—")[:30]),
        ("Fecha del abono", "/".join(reversed(payment.paid_on.split("-")))),
        ("Medio de pago", payment.method.capitalize()),
        ("Abono", money(payment.amount, currency)),
        ("Total", money(total, currency) if total else "—"),
        ("Pagado a la fecha", money(paid, currency)),
        ("Saldo", money(max(total - paid, 0), currency) if total else "—"),
    ]
    pdf = render_receipt(profile.name[:34], f"Comprobante de pago N.° {payment.id}", rows)
    return Response(pdf, media_type="application/pdf")
