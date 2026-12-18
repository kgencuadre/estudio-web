import hmac
import html
import json
import logging
import re
import secrets
import shutil
import uuid
import hashlib
import secrets
import unicodedata
from datetime import datetime, timedelta, timezone
from html import escape as html_escape
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from fastapi.responses import HTMLResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.services import business
from backend.services import catalog
from backend.services import rubros
from backend.routers import orders
from backend.services import custom_fields
from backend.config import settings
from backend.database import get_db
from backend.errors import field_error
from backend.models import (
    Appointment,
    AutomationRun,
    AutomationWorkflow,
    Booking,
    BlogPost,
    Client,
    ClientPortalAccount,
    Conversation,
    DriveConfig,
    EmailConfig,
    EmailLog,
    MessageContentSettings,
    Gallery,
    Message,
    Package,
    Photo,
    PushSubscription,
    SiteSettings,
)
from backend.routers.public import PORTFOLIO_SLUG, _photo_to_out
from backend.routers.inbox import conversation_out, parse_labels
from backend.schemas import (
    AiTestMessage,
    EmailTestDraft,
    AdminLoginRequest,
    PasswordChangeRequest,
    AdminReplyRequest,
    AIConfigOut,
    AIConfigUpdate,
    AppointmentCreate,
    AppointmentOut,
    AppointmentUpdate,
    AutomationNode,
    AutomationRunOut,
    AutomationWorkflowCreate,
    AutomationWorkflowOut,
    AutomationWorkflowUpdate,
    BookingOut,
    ClientCreate,
    ClientOut,
    ClientUpdate,
    ConversationLabelsRequest,
    ConversationOut,
    ConversationRenameRequest,
    ConversationSaveClientRequest,
    DriveConfigOut,
    DriveConfigUpdate,
    EmailConfigOut,
    EmailConfigUpdate,
    EmailLogOut,
    EmailSendRequest,
    MessageContentSettingsOut,
    MessageContentSettingsUpdate,
    GalleryCreate,
    GalleryOut,
    GalleryUpdate,
    PackageCreate,
    PackageOut,
    BlogPostCreate,
    BlogPostOut,
    BlogPostUpdate,
    FAQItem,
    KnowledgeEntryIn,
    KnowledgeEntryOut,
    KnowledgeOverviewOut,
    UnansweredAnswerRequest,
    UnansweredQuestionOut,
    ReminderConfigIn,
    ReminderConfigOut,
    ReminderRunOut,
    ReviewOut,
    SalesFunnelItem,
    SalesFunnelOut,
    BusinessStatsOut,
    ClientPrivacyIn,
    ClientPrivacyOut,
    Testimonial,
    ProcessStep,
)
from backend.services import followup, knowledge, privacy, reminders, stats as business_stats
from backend.services.agent import AI_TEST_SESSION
from backend.services.connections import list_connections
from backend.services.thumbnails import delete_copies, prepare_thumbnail
from backend.services.agenda_rules import check_new_date
from backend.services.automation_preview import preview_trigger
from backend.services.chat_session import issue_token
from backend.services.clients import (
    check_payment, duplicate_response, find_existing_client, find_package,
)
from backend.validators import BookingStatus, CountryCode, Currency, Slug, HexColor, SiteTheme, TimeZoneName, TimesList, WeekdaysList, DatesList, slug_text
from backend.services.agent import AI_SECTIONS, generate_draft_reply, get_or_create_ai_config, list_conversation_files, process_chat_message
from backend.services.ai_inspector import get_cached_status_with_live_usage, inspect_all_providers
from backend.services.agenda import find_appointment_conflict
from backend.services.auth import (
    find_staff, make_admin_token, make_oauth_state, make_staff_token, verify_admin_token, verify_oauth_state,
)
from backend.services.password import PasswordError, change_password
from backend.services.rate_limit import check_rate_limit
from backend.routers.client_portal import _hash as _hash_portal_password
from backend.services.automations import (
    ensure_default_workflows,
    execute_trigger,
)
from backend.services.board import ensure_card_for_appointment
from backend.services.drive import (
    build_auth_url,
    delete_file_from_drive,
    exchange_code_for_tokens,
    get_or_create_drive_config,
    sync_gallery_with_drive,
    upload_photo_to_drive,
)
from backend.services.galleries import (
    cleanup_expired_galleries,
    compute_expires_at,
    delete_gallery_and_files,
    gallery_pending_balance,
    is_payment_locked,
    selection_summary,
)
from backend.services.gmail_api import build_gmail_auth_url, exchange_gmail_code
from backend.services.mailer import get_or_create_email_config, draft_email_config, send_email_smtp
from backend.services import terms
from backend.services import handoff
from backend.services.message_content import get_or_create_message_content_settings, read_message_content_settings, default_email_templates, default_ai_fallbacks
from backend.services.chat_media import save_chat_file
from backend.services.organize import organize
from backend.services.inbox import add_message, already_sent, check_not_blocked, check_quote, one_send_at_a_time, own_send_id, reaches_meta
from backend.services.upload_safety import check_upload
from backend.services.delivery import deliver_text
from backend.services.site_content import photo_url, site_content_out

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AiSwitch(BaseModel):
    paused: bool


class PushSubscriptionIn(BaseModel):
    endpoint: str
    keys: dict[str, str]


class SiteSettingsIn(BaseModel):
    studio_name: str | None = None
    public_description: str | None = None
    currency: Currency | None = None
    country: CountryCode | None = None
    address: str | None = None
    rubro: Slug | None = None
    timezone: TimeZoneName | None = None
    brand_color: HexColor | None = None
    site_theme: SiteTheme | None = None
    booking_times: TimesList | None = None
    booking_weekdays: WeekdaysList | None = None
    booking_blocked_dates: DatesList | None = None
    location_text: str | None = None
    hero_kicker: str | None = None
    hero_title: str | None = None
    hero_portfolio_cta: str | None = None
    hero_contact_cta: str | None = None
    hero_caption: str | None = None
    process_title: str | None = None
    process_items: list[ProcessStep] | None = None
    portfolio_title: str | None = None
    portfolio_description: str | None = None
    instagram_url: str | None = None
    instagram_label: str | None = None
    portfolio_empty_message: str | None = None
    packages_title: str | None = None
    packages_description: str | None = None
    packages_note: str | None = None
    popular_package_label: str | None = None
    package_cta_label: str | None = None
    faq_title: str | None = None
    faq_items: list[FAQItem] | None = None
    testimonials_title: str | None = None
    testimonials: list[Testimonial] | None = Field(default=None, max_length=24)
    booking_title: str | None = None
    booking_description: str | None = None
    booking_success_title: str | None = None
    booking_success_description: str | None = None
    booking_required_note: str | None = None
    booking_name_label: str | None = None
    booking_name_placeholder: str | None = None
    booking_phone_label: str | None = None
    booking_phone_placeholder: str | None = None
    booking_email_label: str | None = None
    booking_email_placeholder: str | None = None
    booking_date_label: str | None = None
    booking_package_label: str | None = None
    booking_package_empty_label: str | None = None
    booking_message_label: str | None = None
    booking_message_placeholder: str | None = None
    booking_submit_label: str | None = None
    contact_phone: str | None = None
    contact_email: str | None = None
    about_title: str | None = None
    about_subtitle: str | None = None
    about_body: str | None = None
    about_photo_id: int | None = None
    blog_intro: str | None = None
    blog_title: str | None = None
    hero_photo_id: int | None = None
    chat_button_label: str | None = None
    chat_greeting: str | None = None
    chat_status_label: str | None = None
    nav_about_label: str | None = None
    nav_blog_label: str | None = None
    nav_portfolio_label: str | None = None
    nav_client_label: str | None = None
    nav_contact_label: str | None = None
    home_blog_all_label: str | None = None
    about_contact_cta_label: str | None = None
    about_blog_cta_label: str | None = None
    blog_back_label: str | None = None
    blog_more_label: str | None = None
    blog_read_label: str | None = None
    blog_empty_label: str | None = None
    blog_error_label: str | None = None
    blog_post_error_label: str | None = None
    booking_sending_label: str | None = None
    chat_phone_label: str | None = None
    chat_phone_placeholder: str | None = None
    chat_input_placeholder: str | None = None
    chat_loading_label: str | None = None
    chat_error_message: str | None = None
    chat_send_label: str | None = None
    chat_upload_title: str | None = None
    chat_fullpage_hint: str | None = None


@router.get("/site-settings")
def get_site_settings(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return site_content_out(db)


@router.put("/site-settings")
def update_site_settings(payload: SiteSettingsIn, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cfg = db.query(SiteSettings).filter(SiteSettings.id == 1).first()
    if not cfg:
        cfg = SiteSettings(id=1)
        db.add(cfg)
    if payload.rubro is not None and payload.rubro not in rubros.available():
        raise field_error("rubro", "ese rubro no existe")
    limits = {
        "studio_name": 120, "country": 2, "address": 200, "rubro": 60, "public_description": 500, "currency": 8, "timezone": 80, "brand_color": 7, "site_theme": 10,
        "booking_times": 400, "booking_weekdays": 20, "booking_blocked_dates": 4000,
        "location_text": 180, "hero_kicker": 180, "hero_title": 180, "hero_portfolio_cta": 80, "hero_contact_cta": 80, "hero_caption": 180,
        "process_title": 180, "portfolio_title": 180, "portfolio_description": 500, "instagram_url": 500, "instagram_label": 100, "portfolio_empty_message": 220,
        "packages_title": 180, "packages_description": 500, "packages_note": 500, "popular_package_label": 100, "package_cta_label": 100, "faq_title": 180,
        "testimonials_title": 180,
        "booking_title": 180, "booking_description": 500, "booking_success_title": 180,
        "booking_success_description": 500, "contact_phone": 80, "contact_email": 180,
        "booking_required_note": 220, "booking_name_label": 100, "booking_name_placeholder": 180,
        "booking_phone_label": 100, "booking_phone_placeholder": 100,
        "booking_email_label": 100, "booking_email_placeholder": 180, "booking_date_label": 100, "booking_package_label": 100,
        "booking_package_empty_label": 120, "booking_message_label": 120,
        "booking_message_placeholder": 300, "booking_submit_label": 100,
        "about_title": 180, "about_subtitle": 300, "about_body": 10000, "blog_intro": 500, "blog_title": 180,
        "chat_button_label": 100, "chat_greeting": 500, "chat_status_label": 160,
        "nav_about_label": 80, "nav_blog_label": 80, "nav_portfolio_label": 80, "nav_client_label": 80, "nav_contact_label": 80,
        "home_blog_all_label": 100, "about_contact_cta_label": 100, "about_blog_cta_label": 100,
        "blog_back_label": 100, "blog_more_label": 100, "blog_read_label": 100, "blog_empty_label": 220, "blog_error_label": 220, "blog_post_error_label": 220,
        "booking_sending_label": 100,
        "chat_phone_label": 100, "chat_phone_placeholder": 180, "chat_input_placeholder": 180,
        "chat_loading_label": 100, "chat_error_message": 220, "chat_send_label": 100, "chat_upload_title": 160,
        "chat_fullpage_hint": 220,
    }
    for key, limit in limits.items():
        value = getattr(payload, key)
        if value is not None:
            setattr(cfg, key, value.strip()[:limit])
    if "process_items" in payload.model_fields_set and payload.process_items is not None:
        cfg.process_items_json = json.dumps([item.model_dump() for item in payload.process_items], ensure_ascii=False)
    if "faq_items" in payload.model_fields_set and payload.faq_items is not None:
        cfg.faq_items_json = json.dumps([item.model_dump() for item in payload.faq_items], ensure_ascii=False)
    if payload.testimonials is not None:
        cfg.testimonials_json = json.dumps([item.model_dump() for item in payload.testimonials], ensure_ascii=False)
    for field in ("about_photo_id", "hero_photo_id"):
        if field in payload.model_fields_set:
            photo_id = getattr(payload, field)
            if photo_id is not None and not db.query(Photo).filter(Photo.id == photo_id, Photo.is_portfolio_featured.is_(True)).first():
                raise HTTPException(status_code=422, detail="Elige una foto publicada en el portfolio")
            setattr(cfg, field, photo_id)
    db.commit()
    return site_content_out(db)


def _post_slug(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-")[:170] or "entrada"


def _blog_post_out(post: BlogPost, db: Session) -> BlogPostOut:
    cover = db.query(Photo).filter(Photo.id == post.cover_photo_id).first() if post.cover_photo_id else None
    return BlogPostOut.model_validate({
        "id": post.id, "slug": post.slug, "title": post.title, "excerpt": post.excerpt,
        "body": post.body, "category": post.category, "cover_photo_id": post.cover_photo_id,
        "cover_image_url": photo_url(cover), "is_published": post.is_published,
        "created_at": post.created_at, "updated_at": post.updated_at,
    })


@router.post("/business/logo")
async def upload_business_logo(file: UploadFile = File(...), db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    content = await file.read(business.MAX_LOGO_BYTES + 1)
    try:
        return {"logo_url": business.save_logo(db, content).logo_url}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/blog-posts")
def list_blog_posts_admin(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return [_blog_post_out(post, db) for post in db.query(BlogPost).order_by(BlogPost.updated_at.desc()).all()]


@router.post("/blog-posts")
def create_blog_post(payload: BlogPostCreate, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    title = payload.title.strip()[:220]
    if not title:
        raise HTTPException(status_code=422, detail="El título es obligatorio")
    slug = _post_slug(payload.slug.strip() or title)
    base, suffix = slug, 2
    while db.query(BlogPost).filter(BlogPost.slug == slug).first():
        slug = f"{base}-{suffix}"; suffix += 1
    if payload.cover_photo_id and not db.query(Photo).filter(Photo.id == payload.cover_photo_id, Photo.is_portfolio_featured.is_(True)).first():
        raise HTTPException(status_code=422, detail="Elige una foto publicada en el portfolio")
    post = BlogPost(slug=slug, title=title, excerpt=payload.excerpt.strip()[:500], body=payload.body.strip()[:50000], category=payload.category.strip()[:100], cover_photo_id=payload.cover_photo_id, is_published=payload.is_published)
    db.add(post); db.commit(); db.refresh(post)
    return _blog_post_out(post, db)


@router.patch("/blog-posts/{post_id}")
def update_blog_post(post_id: int, payload: BlogPostUpdate, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    post = db.query(BlogPost).filter(BlogPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Entrada no encontrada")
    fields = payload.model_dump(exclude_unset=True)
    if "title" in fields:
        fields["title"] = fields["title"].strip()[:220]
        if not fields["title"]: raise HTTPException(status_code=422, detail="El título es obligatorio")
    if "slug" in fields:
        fields["slug"] = _post_slug(fields["slug"].strip() or post.title)
        duplicate = db.query(BlogPost).filter(BlogPost.slug == fields["slug"], BlogPost.id != post_id).first()
        if duplicate: raise HTTPException(status_code=409, detail="Ya existe una entrada con ese enlace")
    if "cover_photo_id" in fields and fields["cover_photo_id"] is not None and not db.query(Photo).filter(Photo.id == fields["cover_photo_id"], Photo.is_portfolio_featured.is_(True)).first():
        raise HTTPException(status_code=422, detail="Elige una foto publicada en el portfolio")
    for key, value in fields.items():
        if key in {"excerpt", "body", "category"}: value = value.strip()
        if key == "excerpt": value = value[:500]
        if key == "body": value = value[:50000]
        if key == "category": value = value[:100]
        setattr(post, key, value)
    db.commit(); db.refresh(post)
    return _blog_post_out(post, db)


@router.delete("/blog-posts/{post_id}")
def delete_blog_post(post_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    post = db.query(BlogPost).filter(BlogPost.id == post_id).first()
    if not post: raise HTTPException(status_code=404, detail="Entrada no encontrada")
    db.delete(post); db.commit()
    return {"ok": True}


def _slugify(text: str) -> str:
    clean = slug_text(text)
    suffix = secrets.token_hex(2)
    return f"{clean or 'galeria'}-{suffix}"


def _link_conversations_to_client(db: Session, client: Client) -> None:
    if not client.phone:
        return
    c_digits = "".join(ch for ch in client.phone if ch.isdigit())
    if len(c_digits) < 6:
        return
    unlinked = db.query(Conversation).filter(Conversation.client_id.is_(None)).all()
    for conv in unlinked:
        conv_digits = "".join(ch for ch in (conv.phone or "") if ch.isdigit())
        if conv_digits and (conv_digits.endswith(c_digits[-8:]) or c_digits.endswith(conv_digits[-8:])):
            conv.client_id = client.id


def _gallery_to_out(g: Gallery) -> GalleryOut:
    sel = selection_summary(g)
    return GalleryOut(
        id=g.id,
        client_id=g.client_id,
        slug=g.slug,
        title=g.title,
        event_date=g.event_date,
        allow_download=g.allow_download,
        is_public=g.is_public,
        has_pin=bool(g.access_pin),
        access_pin=g.access_pin or "",
        expires_at=g.expires_at,
        included_favorites=sel["included_favorites"],
        extra_photo_price=sel["extra_photo_price"],
        selection_submitted_at=sel["selection_submitted_at"],
        selection_locked=sel["selection_locked"],
        selection_notes=sel["selection_notes"],
        selected_count=sel["selected_count"],
        extra_count=sel["extra_count"],
        extra_cost=sel["extra_cost"],
        require_full_payment=bool(g.require_full_payment),
        watermark_enabled=bool(g.watermark_enabled),
        watermark_text=g.watermark_text or "",
        payment_locked=is_payment_locked(g),
        pending_balance=gallery_pending_balance(g),
        created_at=g.created_at,
        client_name=g.client.name if g.client else None,
        photos=[_photo_to_out(p) for p in g.photos],
    )


def _client_to_out(c: Client) -> ClientOut:
    return ClientOut(
        id=c.id,
        name=c.name,
        phone=c.phone,
        email=c.email,
        color_tag=c.color_tag,
        tag_label=c.tag_label,
        package_id=c.package_id,
        package_name=c.package_name,
        total_amount=c.total_amount or 0.0,
        orders_total=round(sum(o.total for o in c.orders if o.status in orders.BILLED), 2),
        amount_paid=c.amount_paid,
        session_date=c.session_date,
        notes=c.notes,
        extra=c.extra or {},
        created_at=c.created_at,
        galleries=[_gallery_to_out(g) for g in c.galleries],
        conversations=[
            ConversationOut(
                id=conv.id,
                channel=conv.channel,
                session_key=conv.session_key,
                phone=conv.phone,
                client_id=conv.client_id,
                client_name=c.name,
                ai_paused=conv.ai_silent,
                created_at=conv.created_at,
                updated_at=conv.updated_at,
                messages=conv.messages,
            )
            for conv in c.conversations
        ],
    )


@router.post("/login")
def admin_login(payload: AdminLoginRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "login", max_requests=5, window_seconds=300)
    if not settings.admin_password_is_safe:
        raise HTTPException(
            status_code=503,
            detail="Panel bloqueado: define una ADMIN_PASSWORD propia en .env y reinicia el servidor.",
        )
    if payload.name.strip():
        user = find_staff(db, payload.name, payload.password)
        if user is None:
            raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos")
        return {"token": make_staff_token(user), "studio_name": business.profile().name, "role": "atencion"}
    if not hmac.compare_digest(payload.password.encode("utf-8"), settings.ADMIN_PASSWORD.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Contraseña incorrecta")
    return {"token": make_admin_token(), "studio_name": business.profile().name}


@router.post("/password")
def admin_change_password(payload: PasswordChangeRequest, request: Request, _: str = Depends(verify_admin_token)):
    check_rate_limit(request, "password", max_requests=5, window_seconds=300)
    # 400 y no 401: un fallo aquí no debe cerrar la sesión.
    if not hmac.compare_digest(payload.current.encode("utf-8"), settings.ADMIN_PASSWORD.encode("utf-8")):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta")
    try:
        change_password(payload.new)
    except PasswordError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except OSError as exc:
        logger.exception("No se pudo guardar la contraseña")
        raise HTTPException(status_code=500, detail="No se pudo guardar la contraseña en .env") from exc
    return {"token": make_admin_token()}


@router.get("/dashboard")
def get_dashboard_stats(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    clients = db.query(Client).all()
    total_revenue = sum(c.amount_paid or 0 for c in clients)
    ai_cfg = get_or_create_ai_config(db)
    has_key = any(
        [
            bool((ai_cfg.gemini_api_key or settings.GEMINI_API_KEY or "").strip()),
            bool((ai_cfg.deepseek_api_key or "").strip()),
            bool((ai_cfg.claude_api_key or "").strip()),
            bool((ai_cfg.openai_api_key or "").strip()),
            bool((ai_cfg.openrouter_api_key or "").strip()),
        ]
    )
    email_cfg = get_or_create_email_config(db)
    return {
        "clients_count": len(clients),
        "total_revenue": total_revenue,
        "galleries_count": db.query(Gallery).count(),
        "bookings_new_count": db.query(Booking).filter(Booking.status == "nuevo").count(),
        "conversations_count": db.query(Conversation).count(),
        "gemini_configured": has_key,
        "last_ai_error": ai_cfg.last_error,
        "whatsapp_configured": bool(settings.WHATSAPP_ACCESS_TOKEN.strip() and settings.WHATSAPP_PHONE_NUMBER_ID.strip()),
        "instagram_configured": bool(
            settings.INSTAGRAM_ACCESS_TOKEN.strip() and settings.INSTAGRAM_APP_SECRET.strip()
        ),
        "email_configured": bool(email_cfg.sender_email.strip() and email_cfg.app_password.strip()),
    }


@router.get("/connections")
def read_connections(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return list_connections(db)


@router.get("/ai-config", response_model=AIConfigOut)
def read_ai_config(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return _ai_config_out(db, get_or_create_ai_config(db))


def _key_preview(val: str) -> str:
    v = (val or "").strip()
    return f"...{v[-6:]}" if len(v) > 6 else ("Configurada" if v else "")


def _ai_config_out(db: Session, cfg) -> AIConfigOut:
    gem_key = (cfg.gemini_api_key or settings.GEMINI_API_KEY or "").strip()
    ds_key = (cfg.deepseek_api_key or "").strip()
    cl_key = (cfg.claude_api_key or "").strip()
    oa_key = (cfg.openai_api_key or "").strip()
    or_key = (cfg.openrouter_api_key or "").strip()
    try:
        prio = [p for p in json.loads(cfg.provider_priority or "[]") if p in ("gemini", "deepseek", "claude", "openai", "openrouter")]
    except Exception:
        prio = []
    for p in ("gemini", "deepseek", "claude", "openai", "openrouter"):
        if p not in prio:
            prio.append(p)
    return AIConfigOut(
        has_gemini_key=bool(gem_key),
        gemini_key_preview=_key_preview(gem_key),
        has_deepseek_key=bool(ds_key),
        deepseek_key_preview=_key_preview(ds_key),
        has_claude_key=bool(cl_key),
        claude_key_preview=_key_preview(cl_key),
        has_openai_key=bool(oa_key),
        openai_key_preview=_key_preview(oa_key),
        has_openrouter_key=bool(or_key),
        openrouter_key_preview=_key_preview(or_key),
        gemini_model=cfg.gemini_model or settings.GEMINI_MODEL,
        deepseek_model=cfg.deepseek_model or "deepseek-chat",
        claude_model=cfg.claude_model or "claude-sonnet-4-20250514",
        openai_model=cfg.openai_model or "gpt-4o-mini",
        openrouter_model=cfg.openrouter_model or "openrouter/free",
        provider_priority=prio,
        last_provider_used=cfg.last_provider_used or "",
        cached_status=get_cached_status_with_live_usage(db, cfg),
        conversation_files=list_conversation_files(),
        last_error=cfg.last_error,
        **{field: getattr(cfg, field) or "" for field in AI_SECTIONS},
    )


@router.put("/ai-config", response_model=AIConfigOut)
def update_ai_config(
    payload: AIConfigUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cfg = get_or_create_ai_config(db)
    for key_field in ("gemini_api_key", "deepseek_api_key", "claude_api_key", "openai_api_key", "openrouter_api_key"):
        val = getattr(payload, key_field)
        if val is not None and val.strip():
            setattr(cfg, key_field, val.strip())
            cfg.last_error = ""
    for model_field in ("gemini_model", "deepseek_model", "claude_model", "openai_model", "openrouter_model"):
        mval = getattr(payload, model_field)
        if mval is not None and mval.strip():
            setattr(cfg, model_field, mval.strip())
    if payload.provider_priority is not None:
        clean_prio = [p for p in payload.provider_priority if p in ("gemini", "deepseek", "claude", "openai", "openrouter")]
        for p in ("gemini", "deepseek", "claude", "openai", "openrouter"):
            if p not in clean_prio:
                clean_prio.append(p)
        cfg.provider_priority = json.dumps(clean_prio)
    sent = payload.model_dump(exclude_unset=True)  # solo actualiza lo que llegó (evita borrar secciones)
    for field in AI_SECTIONS:
        if field in sent:
            setattr(cfg, field, (sent[field] or "").strip())
    db.commit()
    db.refresh(cfg)
    return _ai_config_out(db, cfg)


@router.get("/ai-status")
def read_ai_providers_status(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    """Analyze live provider availability, available models, DeepSeek cash balance, and 5h/24h/7d usage."""
    cfg = get_or_create_ai_config(db)
    return inspect_all_providers(db, cfg)


# --- CLIENTS ---
@router.get("/custom-fields")
def list_custom_fields(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return custom_fields.specs(db)


@router.get("/clients", response_model=list[ClientOut])
def list_clients(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    clients = db.query(Client).order_by(Client.id.desc()).all()
    return [_client_to_out(c) for c in clients]


@router.post("/clients", response_model=ClientOut)
def create_client(payload: ClientCreate, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    package = find_package(db, payload.package_id)
    check_payment(payload.model_dump())
    existing = find_existing_client(db, payload.phone, payload.email)
    if existing and not payload.allow_duplicate:
        return duplicate_response(existing)
    pkg_name = payload.package_name or (package.name if package else "")
    extra = custom_fields.clean(db, "client", payload.extra)

    client = Client(
        name=payload.name,
        phone=payload.phone.strip(),
        email=payload.email.strip(),
        color_tag=payload.color_tag,
        tag_label=payload.tag_label.strip() or "Cliente",
        package_id=payload.package_id,
        package_name=pkg_name,
        total_amount=payload.total_amount,
        amount_paid=payload.amount_paid,
        session_date=payload.session_date,
        notes=payload.notes.strip(),
        extra=extra,
    )
    db.add(client)
    db.commit()
    db.refresh(client)
    _link_conversations_to_client(db, client)
    db.commit()
    db.refresh(client)
    return _client_to_out(client)


@router.patch("/clients/{client_id}", response_model=ClientOut)
def update_client(
    client_id: int,
    payload: ClientUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    data = payload.model_dump(exclude_unset=True)
    if data.get("package_id") != client.package_id:
        package = find_package(db, data.get("package_id"))
        if package and not data.get("package_name"):
            data = {**data, "package_name": package.name}
    check_payment(data, client)
    if "extra" in data:
        data = {**data, "extra": custom_fields.clean(db, "client", data["extra"], client.extra)}
    for k, v in data.items():
        if k != "allow_credit":
            setattr(client, k, v)
    _link_conversations_to_client(db, client)
    db.commit()
    db.refresh(client)
    return _client_to_out(client)


@router.delete("/clients/{client_id}")
def delete_client(client_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    db.query(Conversation).filter(Conversation.client_id == client_id).update({"client_id": None})
    db.query(Appointment).filter(Appointment.client_id == client_id).update({"client_id": None})
    db.query(Booking).filter(Booking.client_id == client_id).update({"client_id": None})
    db.query(Gallery).filter(Gallery.client_id == client_id).update({"client_id": None})
    db.query(EmailLog).filter(EmailLog.client_id == client_id).update({"client_id": None})
    db.delete(client)
    db.commit()
    return {"deleted": True}


@router.get("/clients/{client_id}/portal-account")
def get_client_portal_account(client_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    account = db.query(ClientPortalAccount).filter_by(client_id=client_id).first()
    return {"enabled": bool(account), "email": account.email if account else ""}


@router.put("/clients/{client_id}/portal-account")
def save_client_portal_account(client_id: int, payload: dict, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    client = db.query(Client).filter_by(id=client_id).first()
    if not client: raise HTTPException(status_code=404, detail="Cliente no encontrado")
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    if "@" not in email or len(email) > 180: raise HTTPException(status_code=400, detail="Ingresa un correo válido")
    account = db.query(ClientPortalAccount).filter_by(client_id=client_id).first()
    conflict = db.query(ClientPortalAccount).filter(ClientPortalAccount.email == email, ClientPortalAccount.client_id != client_id).first()
    if conflict: raise HTTPException(status_code=409, detail="Ese correo ya pertenece a otra cuenta")
    if not account and len(password) < 8: raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 8 caracteres")
    if not account:
        account = ClientPortalAccount(client_id=client_id, email=email, password_hash=_hash_portal_password(password))
        db.add(account)
    else:
        account.email = email
        if password:
            if len(password) < 8: raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 8 caracteres")
            account.password_hash = _hash_portal_password(password)
    db.commit()
    return {"enabled": True, "email": account.email}


@router.delete("/clients/{client_id}/portal-account")
def delete_client_portal_account(client_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    db.query(ClientPortalAccount).filter_by(client_id=client_id).delete()
    db.commit()
    return {"enabled": False}


# --- PACKAGES ---
@router.get("/packages", response_model=list[PackageOut])
def list_all_packages(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return db.query(Package).order_by(Package.price.asc()).all()


@router.post("/packages", response_model=PackageOut)
def create_package(payload: PackageCreate, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    pkg = Package(**payload.model_dump())
    db.add(pkg)
    db.commit()
    db.refresh(pkg)
    return pkg


@router.patch("/packages/{pkg_id}", response_model=PackageOut)
def update_package(
    pkg_id: int,
    payload: PackageCreate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    pkg = db.query(Package).filter(Package.id == pkg_id).first()
    if not pkg:
        raise HTTPException(status_code=404, detail=terms.fill("{Servicio} no {encontrado|encontrada:servicio}"))
    for k, v in payload.model_dump().items():
        setattr(pkg, k, v)
    db.commit()
    db.refresh(pkg)
    return pkg


@router.post("/packages/{pkg_id}/photo", response_model=PackageOut)
async def upload_package_photo(
    pkg_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    pkg = db.get(Package, pkg_id)
    if not pkg:
        raise HTTPException(status_code=404, detail=terms.fill("{Servicio} no {encontrado|encontrada:servicio}"))
    content = await file.read(catalog.MAX_PHOTO_BYTES + 1)
    try:
        return catalog.save_photo(db, pkg, content)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/packages/{pkg_id}")
def delete_package(pkg_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    pkg = db.query(Package).filter(Package.id == pkg_id).first()
    if not pkg:
        raise HTTPException(status_code=404, detail=terms.fill("{Servicio} no {encontrado|encontrada:servicio}"))
    has_refs = (
        db.query(Client).filter(Client.package_id == pkg_id).first() is not None
        or db.query(Booking).filter(Booking.package_id == pkg_id).first() is not None
    )
    if has_refs:
        pkg.is_active = False
        db.commit()
        return {"deleted": False, "deactivated": True}
    db.delete(pkg)
    db.commit()
    catalog.delete_photo(pkg_id)
    return {"deleted": True, "deactivated": False}


# --- GALLERIES & PHOTOS ---
@router.get("/galleries", response_model=list[GalleryOut])
def list_galleries(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cleanup_expired_galleries(db)
    galleries = db.query(Gallery).order_by(Gallery.id.desc()).all()
    return [_gallery_to_out(g) for g in galleries]


@router.post("/galleries", response_model=GalleryOut)
def create_gallery(payload: GalleryCreate, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    slug = (payload.slug or "").strip() or _slugify(payload.title)
    if db.query(Gallery).filter(Gallery.slug == slug).first():
        slug = _slugify(payload.title)
    gallery = Gallery(
        client_id=payload.client_id,
        slug=slug,
        title=payload.title.strip(),
        event_date=payload.event_date.strip(),
        allow_download=payload.allow_download,
        is_public=payload.is_public,
        access_pin=(payload.access_pin or "").strip(),
        expires_at=compute_expires_at(payload.expires_value, payload.expires_unit),
        included_favorites=payload.included_favorites,
        extra_photo_price=round(float(payload.extra_photo_price or 0.0), 2),
        require_full_payment=payload.require_full_payment,
        watermark_enabled=payload.watermark_enabled,
        watermark_text=(payload.watermark_text or "").strip(),
    )
    db.add(gallery)
    db.commit()
    db.refresh(gallery)
    return _gallery_to_out(gallery)


@router.patch("/galleries/{gallery_id}", response_model=GalleryOut)
def update_gallery(
    gallery_id: int,
    payload: GalleryUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada")
    if payload.title is not None and payload.title.strip():
        gallery.title = payload.title.strip()
    if payload.event_date is not None:
        gallery.event_date = payload.event_date.strip()
    if payload.allow_download is not None:
        gallery.allow_download = payload.allow_download
    if payload.is_public is not None:
        gallery.is_public = payload.is_public
    if payload.access_pin is not None:
        gallery.access_pin = payload.access_pin.strip()
    if payload.clear_expiration:
        gallery.expires_at = None
        gallery.expiry_notified_at = None
    elif payload.expires_value is not None and payload.expires_unit:
        gallery.expires_at = compute_expires_at(payload.expires_value, payload.expires_unit)
        gallery.expiry_notified_at = None
    if payload.included_favorites is not None:
        gallery.included_favorites = payload.included_favorites
    if payload.extra_photo_price is not None:
        gallery.extra_photo_price = round(float(payload.extra_photo_price), 2)
    if payload.selection_locked is not None:
        gallery.selection_locked = payload.selection_locked
    if payload.require_full_payment is not None:
        gallery.require_full_payment = payload.require_full_payment
    if payload.watermark_enabled is not None:
        gallery.watermark_enabled = payload.watermark_enabled
    if payload.watermark_text is not None:
        gallery.watermark_text = payload.watermark_text.strip()
    db.commit()
    db.refresh(gallery)
    return _gallery_to_out(gallery)


@router.post("/galleries/{gallery_id}/photos")
def upload_photos(
    gallery_id: int,
    files: list[UploadFile] = File(...),
    upload_keys: list[str] = Form(default=[]),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada")

    drive_cfg = get_or_create_drive_config(db)
    use_drive = bool(drive_cfg.enabled and drive_cfg.refresh_token)

    uploaded = []
    upload_dir = Path(settings.UPLOAD_DIR)
    # Primero se comprueban todos: si uno no sirve, no se guarda ninguno.
    for file in files:
        check_upload(file)
        file.file.seek(0)

    for index, file in enumerate(files):
        key = upload_keys[index][:64] if index < len(upload_keys) else ""
        # Un reintento tras un corte reenvía la foto: si ya entró, no se guarda otra vez.
        saved = db.query(Photo).filter(Photo.gallery_id == gallery.id, Photo.upload_key == key).first() if key else None
        if saved:
            uploaded.append(_photo_to_out(saved))
            continue
        safe = check_upload(file)
        unique_name = f"{gallery.slug}_{uuid.uuid4().hex[:10]}{safe.extension}"

        if use_drive:
            drive_id = upload_photo_to_drive(
                db,
                drive_cfg,
                gallery,
                safe.name,
                safe.data,
                safe.content_type,
            )
            photo = Photo(
                gallery_id=gallery.id,
                filename=unique_name,
                original_name=safe.name,
                is_portfolio_featured=False,
                storage_type="drive",
                drive_file_id=drive_id,
                upload_key=key,
            )
        else:
            dest = upload_dir / unique_name
            dest.write_bytes(safe.data)
            photo = Photo(
                gallery_id=gallery.id,
                filename=unique_name,
                original_name=safe.name,
                is_portfolio_featured=False,
                storage_type="local",
                upload_key=key,
            )
        prepare_thumbnail(safe.data, unique_name)
        db.add(photo)
        db.commit()
        db.refresh(photo)
        uploaded.append(_photo_to_out(photo))
    return {"uploaded": uploaded}


@router.patch("/photos/{photo_id}/toggle-featured")
def toggle_photo_featured(photo_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    photo = db.query(Photo).filter(Photo.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto no encontrada")
    photo.is_portfolio_featured = not photo.is_portfolio_featured
    db.commit()
    return _photo_to_out(photo)


@router.delete("/photos/{photo_id}")
def delete_photo(photo_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    photo = db.query(Photo).filter(Photo.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto no encontrada")
    if photo.storage_type == "drive" and photo.drive_file_id:
        try:
            delete_file_from_drive(db, photo.drive_file_id)
        except Exception:
            pass
    else:
        file_path = Path(settings.UPLOAD_DIR) / photo.filename
        if file_path.exists():
            file_path.unlink()
    delete_copies(photo.filename)
    db.delete(photo)
    db.commit()
    return {"deleted": True}


@router.post("/galleries/{gallery_id}/sync-drive")
def sync_gallery_drive(gallery_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada")
    try:
        result = sync_gallery_with_drive(db, gallery)
        return result
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/galleries/{gallery_id}")
def delete_gallery(gallery_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    gallery = db.query(Gallery).filter(Gallery.id == gallery_id).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada")
    delete_gallery_and_files(db, gallery)
    return {"deleted": True}


# --- BOOKINGS / LEADS ---
@router.get("/bookings", response_model=list[BookingOut])
def list_bookings(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return db.query(Booking).order_by(Booking.id.desc()).all()


@router.patch("/bookings/{booking_id}/status")
def update_booking_status(
    booking_id: int,
    status: BookingStatus,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    booking.status = status
    db.commit()
    return {"id": booking.id, "status": booking.status}


@router.post("/bookings/{booking_id}/convert", response_model=ClientOut)
def convert_booking_to_client(
    booking_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")

    if booking.client_id:
        existing = db.query(Client).filter(Client.id == booking.client_id).first()
        if existing:
            return _client_to_out(existing)

    # La misma persona con otra solicitud: se enlaza a su ficha, sin crear otra.
    known = find_existing_client(db, booking.phone, booking.email)
    if known:
        booking.client_id = known.id
        booking.status = "confirmado"
        db.commit()
        db.refresh(known)
        return _client_to_out(known)

    pkg_price = 0.0
    if booking.package_id:
        pkg = db.query(Package).filter(Package.id == booking.package_id).first()
        if pkg:
            pkg_price = pkg.price

    client = Client(
        name=booking.name,
        phone=booking.phone,
        email=booking.email,
        color_tag="#10b981",
        tag_label="Reserva Web",
        package_id=booking.package_id,
        package_name=booking.package_name,
        amount_paid=pkg_price,
        session_date=booking.preferred_date,
        notes=booking.message,
    )
    db.add(client)
    db.commit()
    db.refresh(client)
    booking.client_id = client.id
    booking.status = "confirmado"
    _link_conversations_to_client(db, client)
    db.commit()
    db.refresh(client)
    return _client_to_out(client)


@router.post("/portfolio/ensure", response_model=GalleryOut)
def ensure_portfolio_gallery(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    """Devuelve o crea una galería permanente dedicada para fotos del Portafolio Público."""
    gal = db.query(Gallery).filter(Gallery.slug == PORTFOLIO_SLUG).first()
    if not gal:
        gal = Gallery(
            client_id=None,
            slug=PORTFOLIO_SLUG,
            title="Portafolio Público (Web)",
            event_date="",
            allow_download=False,
            is_public=True,
        )
        db.add(gal)
        db.commit()
        db.refresh(gal)
    return _gallery_to_out(gal)


@router.post("/portfolio/photos")
def upload_portfolio_photos(
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    admin: str = Depends(verify_admin_token),
):
    """Sube fotos directo a la web, también en negocios sin galerías privadas."""
    gallery = ensure_portfolio_gallery(db, admin)
    uploaded = upload_photos(gallery.id, files, [], db, admin)["uploaded"]
    ids = [photo.id for photo in uploaded]
    db.query(Photo).filter(Photo.id.in_(ids)).update({Photo.is_portfolio_featured: True})
    db.commit()
    return {"uploaded": [_photo_to_out(db.get(Photo, photo_id)) for photo_id in ids]}


# --- CONVERSATIONS ---
@router.get("/push/config")
def get_push_config(_: str = Depends(verify_admin_token)):
    return {"public_key": settings.VAPID_PUBLIC_KEY}


@router.get("/calendar/ics-link")
def get_calendar_ics_link(request: Request, _: str = Depends(verify_admin_token)):
    if not settings.CALENDAR_ICS_TOKEN:
        raise HTTPException(status_code=503, detail="El enlace ICS no está configurado en el servidor")
    return {"url": str(request.base_url).rstrip("/") + f"/calendar.ics/{settings.CALENDAR_ICS_TOKEN}"}


@router.post("/push/subscriptions")
def save_push_subscription(payload: PushSubscriptionIn, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    p256dh = payload.keys.get("p256dh", "")
    auth = payload.keys.get("auth", "")
    if not payload.endpoint.startswith("https://") or not p256dh or not auth:
        raise HTTPException(status_code=400, detail="Suscripción push inválida")
    sub = db.query(PushSubscription).filter(PushSubscription.endpoint == payload.endpoint).first()
    if not sub:
        sub = PushSubscription(endpoint=payload.endpoint, p256dh=p256dh, auth=auth)
        db.add(sub)
    else:
        sub.p256dh, sub.auth = p256dh, auth
    db.commit()
    return {"ok": True}


@router.delete("/push/subscriptions")
def remove_push_subscription(payload: PushSubscriptionIn, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    db.query(PushSubscription).filter(PushSubscription.endpoint == payload.endpoint).delete()
    db.commit()
    return {"ok": True}


@router.patch("/conversations/{conv_id}/rename")
def rename_conversation_contact(
    conv_id: int,
    payload: ConversationRenameRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    new_name = payload.name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="El nombre no puede estar vacío")
    conv.contact_name = new_name
    if conv.client:
        conv.client.name = new_name
    db.commit()
    return {"id": conv.id, "contact_name": conv.contact_name, "client_name": conv.client.name if conv.client else None}


@router.post("/conversations/{conv_id}/save-client")
def save_conversation_as_client(
    conv_id: int,
    payload: ConversationSaveClientRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    if conv.client_id and conv.client:
        return {"client_id": conv.client.id, "client_name": conv.client.name, "already_existed": True}

    phone = (payload.phone or conv.phone or "").strip()
    name = (payload.name or conv.contact_name or phone or f"Contacto #{conv.id}").strip()

    # Check if a client with the same phone already exists
    existing = None
    c_digits = "".join(ch for ch in phone if ch.isdigit())
    if len(c_digits) >= 6:
        for c in db.query(Client).all():
            other_digits = "".join(ch for ch in (c.phone or "") if ch.isdigit())
            if other_digits and (other_digits.endswith(c_digits[-8:]) or c_digits.endswith(other_digits[-8:])):
                existing = c
                break

    if existing:
        conv.client_id = existing.id
        if not conv.contact_name:
            conv.contact_name = existing.name
        db.commit()
        _link_conversations_to_client(db, existing)
        db.commit()
        return {"client_id": existing.id, "client_name": existing.name, "already_existed": True}

    client = Client(
        name=name,
        phone=phone,
        color_tag="#10b981" if conv.channel == "whatsapp" else "#f59e0b",
        tag_label="WhatsApp" if conv.channel == "whatsapp" else "Chat Web",
        notes=(payload.notes or f"Guardado desde chat ({conv.channel})").strip(),
    )
    db.add(client)
    db.commit()
    db.refresh(client)
    conv.client_id = client.id
    conv.contact_name = client.name
    if phone and not conv.phone:
        conv.phone = phone
    _link_conversations_to_client(db, client)
    db.commit()
    return {"client_id": client.id, "client_name": client.name, "already_existed": False}


@router.patch("/conversations/{conv_id}/archive")
def toggle_conversation_archive(conv_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    conv.is_archived = not bool(conv.is_archived)
    db.commit()
    return {"id": conv.id, "is_archived": conv.is_archived}


@router.patch("/conversations/{conv_id}/star")
def toggle_conversation_star(conv_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    conv.is_starred = not bool(conv.is_starred)
    db.commit()
    exported_file = None
    automations_ran: list[dict] = []
    if conv.is_starred:
        automations_ran = execute_trigger(
            db,
            "chat_starred",
            {
                "conversation_id": conv.id,
                "name": (conv.client.name if conv.client else "") or conv.contact_name or conv.phone or "Cliente",
                "phone": conv.phone or "",
                "channel": conv.channel,
                "labels": parse_labels(conv.labels_json),
                "client_id": conv.client_id,
            },
        )
        if any("Chat exportado a .md" in run.get("summary", "") for run in automations_ran):
            exported_file = f"estrella_chat_{conv.id}.md"
    return {
        "id": conv.id,
        "is_starred": conv.is_starred,
        "exported_file": exported_file,
        "automations": automations_ran,
    }


@router.patch("/conversations/{conv_id}/labels")
def update_conversation_labels(
    conv_id: int,
    payload: ConversationLabelsRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    prev_labels = set(parse_labels(conv.labels_json))
    clean_labels = []
    for lbl in payload.labels:
        s = lbl.strip()
        if s and s not in clean_labels:
            clean_labels.append(s)
    conv.labels_json = json.dumps(clean_labels, ensure_ascii=False)
    db.commit()
    added = [lbl for lbl in clean_labels if lbl not in prev_labels]
    if added:
        execute_trigger(
            db,
            "chat_labeled",
            {
                "conversation_id": conv.id,
                "name": (conv.client.name if conv.client else "") or conv.contact_name or conv.phone or "Cliente",
                "phone": conv.phone or "",
                "channel": conv.channel,
                "chat_label": added[-1],
                "labels": clean_labels,
                "client_id": conv.client_id,
            },
        )
    return {"id": conv.id, "labels": clean_labels}


@router.delete("/conversations/{conv_id}")
def delete_conversation(conv_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    db.delete(conv)
    db.commit()
    return {"deleted": True}


@router.patch("/conversations/{conv_id}/toggle-ai")
def toggle_conversation_ai(
    conv_id: int, data: AiSwitch | None = None, db: Session = Depends(get_db), _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    # El panel dice lo que quiere: su pantalla puede estar atrasada si la pausa ya venció.
    paused = data.paused if data else not conv.ai_silent
    conv.ai_paused, conv.ai_resume_at = paused, None
    if not paused:
        conv.needs_help = False
    db.commit()
    return {"id": conv.id, "ai_paused": conv.ai_paused}


def _commit_once(db: Session, external_id: str) -> bool:
    """Confirma el envío. False si otro proceso ya guardó el mismo id (el índice único lo rechazó)."""
    try:
        db.commit()
        return True
    except IntegrityError:
        db.rollback()
        if external_id and already_sent(db, external_id):
            return False
        raise


def _check_quote(db: Session, conv_id: int, reply_to_id: int | None) -> None:
    try:
        check_quote(db, conv_id, reply_to_id)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@router.post("/conversations/{conv_id}/reply")
async def reply_conversation_manually(
    conv_id: int,
    payload: AdminReplyRequest,
    request: Request,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    text = payload.message.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Mensaje vacío")
    check_not_blocked(conv)
    external_id = own_send_id(conv.id, payload.client_id)
    async with one_send_at_a_time(external_id):
        if already_sent(db, external_id):
            return {"ok": True, "sent_whatsapp": False, "sent_instagram": False}
        _check_quote(db, conv.id, payload.reply_to_id)
        sent_wa, sent_ig = await deliver_text(conv, text, db=db)
        add_message(db, conv.id, role="assistant", content=text, author=request.state.author,
                    external_id=external_id, reply_to_id=payload.reply_to_id)
        handoff.person_wrote(db, conv)
        organize(db, conv, unread=False)  # contestar es haber leído
        conv.updated_at = datetime.now(timezone.utc)
        if not _commit_once(db, external_id):
            return {"ok": True, "sent_whatsapp": False, "sent_instagram": False}
    return {"ok": True, "sent_whatsapp": sent_wa, "sent_instagram": sent_ig}


@router.post("/conversations/{conv_id}/reply-file")
async def reply_conversation_file(
    conv_id: int,
    request: Request,
    file: UploadFile = File(...),
    caption: str = Form(default="", max_length=4000),
    client_id: str = Form(default="", max_length=64),
    reply_to_id: int | None = Form(default=None),
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    if reaches_meta(conv.channel, conv.session_key, conv.phone):
        raise HTTPException(status_code=501, detail="Los archivos por WhatsApp e Instagram todavía no están conectados")
    check_not_blocked(conv)
    external_id = own_send_id(conv.id, client_id)
    async with one_send_at_a_time(external_id):
        sent = already_sent(db, external_id)
        if sent:
            return {"ok": True, "attachment_url": sent.attachment_url}
        _check_quote(db, conv.id, reply_to_id)
        url, mime = await save_chat_file(file)
        add_message(
            db, conv.id, role="assistant", content=caption.strip(), author=request.state.author,
            attachment_url=url, attachment_type=mime, external_id=external_id, reply_to_id=reply_to_id,
            meta={"name": (file.filename or "")[:120]},
        )
        handoff.person_wrote(db, conv)
        organize(db, conv, unread=False)
        conv.updated_at = datetime.now(timezone.utc)
        if not _commit_once(db, external_id):
            sent = already_sent(db, external_id)
            return {"ok": True, "attachment_url": sent.attachment_url if sent else url}
    return {"ok": True, "attachment_url": url}


@router.post("/conversations/{conv_id}/draft-reply")
def draft_conversation_reply(
    conv_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    return {"draft": generate_draft_reply(db, conv)}


@router.get("/ai-test/session")
def ai_test_session(_: str = Depends(verify_admin_token)):
    return {"session_id": issue_token(AI_TEST_SESSION)}


@router.post("/ai-test/reset")
def reset_ai_test_sandbox(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    conv = db.query(Conversation).filter(Conversation.session_key == f"web:{AI_TEST_SESSION}").first()
    if conv:
        db.delete(conv)
        db.commit()
    return {"reset": True}


@router.post("/ai-test/message")
def ai_test_message(
    payload: AiTestMessage,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    reply, using_fallback = process_chat_message(
        db,
        channel="web",
        session_key=f"web:{AI_TEST_SESSION}",
        user_message=payload.message.strip(),
        draft_instructions=payload.draft,
    )
    return {"reply": reply, "using_fallback": using_fallback}


# --- APPOINTMENTS (AGENDA INTERNA) ---
@router.get("/appointments", response_model=list[AppointmentOut])
def list_appointments(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return db.query(Appointment).order_by(Appointment.date.asc(), Appointment.time.asc()).all()


@router.post("/appointments", response_model=AppointmentOut)
def create_appointment(
    payload: AppointmentCreate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    if not payload.is_personal:
        client = db.query(Client).filter(Client.id == payload.client_id).first() if payload.client_id else None
        if not client:
            raise HTTPException(status_code=400, detail="Selecciona un cliente existente en la base de datos")
        payload.client_name = client.name
        payload.phone = client.phone
        payload.package_name = client.package_name
    if payload.duration_minutes < 5 or payload.duration_minutes > 1440:
        raise HTTPException(status_code=400, detail="La duración debe estar entre 5 minutos y 24 horas")
    if payload.status != "cancelada":
        conflict = find_appointment_conflict(db, payload.date, payload.time, duration_minutes=payload.duration_minutes)
        if conflict:
            raise HTTPException(
                status_code=409,
                detail=f"Conflicto de horario: ya existe '{conflict.title}' el {payload.date} a las {payload.time}.",
            )
    extra = {} if payload.is_personal else custom_fields.clean(db, "appointment", payload.extra)
    appt = Appointment(**{**payload.model_dump(), "extra": extra}, created_by="admin")
    db.add(appt)
    db.commit()
    db.refresh(appt)
    ensure_card_for_appointment(db, appt)
    if not appt.is_personal:
        execute_trigger(
            db,
            "appointment_created",
            {
                "appointment_id": appt.id,
                "client_id": appt.client_id,
                "name": appt.client_name,
                "phone": appt.phone,
                "package_name": appt.package_name,
                "date": appt.date,
                "time": appt.time,
                "duration": appt.duration_minutes,
                "duration_minutes": appt.duration_minutes,
                "notes": appt.notes,
                "status": appt.status,
                "assigned_to": appt.assigned_to,
                "channel": "admin",
            },
        )
    return appt


@router.patch("/appointments/{appt_id}", response_model=AppointmentOut)
def update_appointment(
    appt_id: int,
    payload: AppointmentUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    appt = db.query(Appointment).filter(Appointment.id == appt_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Cita no encontrada")
    updates = payload.model_dump(exclude_unset=True)
    check_new_date(updates, appt.date)
    if "extra" in updates and not updates.get("is_personal", appt.is_personal):
        updates = {**updates, "extra": custom_fields.clean(db, "appointment", updates["extra"], appt.extra)}
    previous_status = appt.status
    watched_fields = {"date", "time", "duration_minutes", "title", "notes", "location", "package_name", "client_id", "client_name", "phone", "assigned_to"}
    appointment_data_changed = any(key in updates and updates[key] != getattr(appt, key) for key in watched_fields)
    next_date = updates.get("date", appt.date)
    next_time = updates.get("time", appt.time)
    next_status = updates.get("status", appt.status)
    next_duration = updates.get("duration_minutes", appt.duration_minutes)
    if next_duration < 5 or next_duration > 1440:
        raise HTTPException(status_code=400, detail="La duración debe estar entre 5 minutos y 24 horas")
    next_personal = updates.get("is_personal", appt.is_personal)
    if not next_personal:
        client_id = updates.get("client_id", appt.client_id)
        client = db.query(Client).filter(Client.id == client_id).first() if client_id else None
        if not client and appt.client_name:
            client = db.query(Client).filter(Client.name.ilike(appt.client_name.strip())).first()
        if not client:
            raise HTTPException(status_code=400, detail="Selecciona un cliente existente en la base de datos")
        updates.update(client_id=client.id, client_name=client.name, phone=client.phone, package_name=client.package_name)
    if next_status != "cancelada":
        conflict = find_appointment_conflict(db, next_date, next_time, exclude_id=appt.id, duration_minutes=next_duration)
        if conflict:
            raise HTTPException(
                status_code=409,
                detail=f"Conflicto de horario: ya existe '{conflict.title}' el {next_date} a las {next_time}.",
            )
    for k, v in updates.items():
        setattr(appt, k, v)
    db.commit()
    db.refresh(appt)
    ensure_card_for_appointment(db, appt)
    if not appt.is_personal and (previous_status != appt.status or appointment_data_changed):
        client = db.query(Client).filter(Client.id == appt.client_id).first() if appt.client_id else None
        context = {
            "appointment_id": appt.id, "client_id": appt.client_id, "name": appt.client_name,
            "email": client.email if client else "", "phone": appt.phone, "package_name": appt.package_name,
            "date": appt.date, "time": appt.time, "duration": appt.duration_minutes,
            "duration_minutes": appt.duration_minutes, "notes": appt.notes, "location": appt.location,
            "assigned_to": appt.assigned_to,
            "status": appt.status, "previous_status": previous_status,
        }
        if previous_status != appt.status:
            execute_trigger(db, "appointment_status_changed", context)
        elif appointment_data_changed:
            execute_trigger(db, "appointment_updated", context)
    return appt


@router.delete("/appointments/{appt_id}")
def delete_appointment(appt_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    appt = db.query(Appointment).filter(Appointment.id == appt_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Cita no encontrada")
    db.delete(appt)
    db.commit()
    return {"deleted": True}


# --- AUTOMATIONS (N8N-STYLE WORKFLOWS) ---
def _wf_to_out(wf: AutomationWorkflow) -> AutomationWorkflowOut:
    try:
        raw_nodes = json.loads(wf.nodes_json or "[]")
    except Exception:
        raw_nodes = []
    return AutomationWorkflowOut(
        id=wf.id,
        name=wf.name,
        description=wf.description,
        trigger_type=wf.trigger_type,
        is_active=wf.is_active,
        nodes=[AutomationNode(**n) for n in raw_nodes],
        created_at=wf.created_at,
        updated_at=wf.updated_at,
    )


TRIGGER_LABELS = {
    "sale_closed": "Bot cierra una venta",
    "booking_requested": "Cliente envía solicitud de reserva web",
    "appointment_created": "Se agenda una nueva cita",
    "appointment_updated": "Se actualizan los datos de una cita",
    "appointment_status_changed": "Cambia el estado de una cita",
    "chat_starred": "Se marca un chat con estrella ★",
    "chat_labeled": "Se asigna una etiqueta al chat",
}


@router.get("/automations", response_model=list[AutomationWorkflowOut])
def list_automations(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    ensure_default_workflows(db)
    wfs = db.query(AutomationWorkflow).order_by(AutomationWorkflow.id.asc()).all()
    return [_wf_to_out(w) for w in wfs]


@router.post("/automations", response_model=AutomationWorkflowOut)
def create_automation(
    payload: AutomationWorkflowCreate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    nodes = [n.model_dump() for n in payload.nodes]
    if not nodes or nodes[0].get("type") != "trigger":
        nodes.insert(
            0,
            {
                "id": f"node_trigger_{payload.trigger_type}",
                "type": "trigger",
                "action": payload.trigger_type,
                "label": TRIGGER_LABELS.get(payload.trigger_type, payload.trigger_type),
                "enabled": True,
                "config": {},
            },
        )
    wf = AutomationWorkflow(
        name=payload.name.strip() or "Nueva Automatización",
        description=payload.description.strip(),
        trigger_type=payload.trigger_type,
        is_active=payload.is_active,
        nodes_json=json.dumps(nodes, ensure_ascii=False),
    )
    db.add(wf)
    db.commit()
    db.refresh(wf)
    return _wf_to_out(wf)


@router.patch("/automations/{wf_id}", response_model=AutomationWorkflowOut)
def update_automation(
    wf_id: int,
    payload: AutomationWorkflowUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    wf = db.query(AutomationWorkflow).filter(AutomationWorkflow.id == wf_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Flujo no encontrado")
    was_active = wf.is_active
    if payload.name is not None:
        wf.name = payload.name
    if payload.description is not None:
        wf.description = payload.description
    if payload.trigger_type is not None:
        wf.trigger_type = payload.trigger_type
    if payload.is_active is not None:
        wf.is_active = payload.is_active
    if payload.nodes is not None:
        wf.nodes_json = json.dumps([n.model_dump() for n in payload.nodes], ensure_ascii=False)
    db.commit()
    db.refresh(wf)
    if not was_active and wf.is_active:
        from backend.services.push_notifications import notify_admins
        notify_admins(
            db,
            title="Automatización activada",
            body=f"{wf.name} quedó activa.",
            url="/admin?tab=automations",
        )
    return _wf_to_out(wf)


@router.delete("/automations/{wf_id}")
def delete_automation(wf_id: int, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    wf = db.query(AutomationWorkflow).filter(AutomationWorkflow.id == wf_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Flujo no encontrado")
    db.query(AutomationRun).filter(AutomationRun.workflow_id == wf_id).delete()
    db.delete(wf)
    db.commit()
    return {"deleted": True}


@router.get("/automations/runs", response_model=list[AutomationRunOut])
def list_automation_runs(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return db.query(AutomationRun).order_by(AutomationRun.id.desc()).limit(25).all()


@router.post("/automations/test")
def test_automation_pipeline(
    workflow_id: int | None = None,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    trigger = "sale_closed"
    if workflow_id is not None:
        wf = db.query(AutomationWorkflow).filter(AutomationWorkflow.id == workflow_id).first()
        if not wf:
            raise HTTPException(status_code=404, detail="Flujo no encontrado")
        trigger = wf.trigger_type
    results = preview_trigger(
        db,
        trigger,
        {
            "name": "Cliente Prueba Flujo",
            "phone": "+56900000000",
            "package_name": terms.fill("{Servicio} de ejemplo"),
            "amount": 50000.0,
            "date": "2026-12-20",
            "time": "16:00",
            "channel": "whatsapp",
            "chat_label": "VIP",
            "labels": ["VIP", "Cotizando"],
            "notes": "Ejecución de prueba desde el editor de automatizaciones",
        },
        workflow_id=workflow_id,
    )
    return {"executed": results}


# --- GOOGLE DRIVE STORAGE ---
@router.get("/drive-config", response_model=DriveConfigOut)
def read_drive_config(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cfg = get_or_create_drive_config(db)
    return DriveConfigOut(
        enabled=cfg.enabled,
        connected=bool(cfg.refresh_token),
        connected_email=cfg.connected_email,
        client_id=cfg.client_id,
        has_client_secret=bool(cfg.client_secret),
        root_folder_id=cfg.root_folder_id,
        last_error=cfg.last_error,
    )


@router.put("/drive-config", response_model=DriveConfigOut)
def update_drive_config(
    payload: DriveConfigUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cfg = get_or_create_drive_config(db)
    cfg.client_id = payload.client_id.strip()
    if payload.client_secret is not None and payload.client_secret.strip():
        cfg.client_secret = payload.client_secret.strip()
    if payload.root_folder_id is not None:
        cfg.root_folder_id = payload.root_folder_id.strip()
    cfg.enabled = payload.enabled
    db.commit()
    db.refresh(cfg)
    return DriveConfigOut(
        enabled=cfg.enabled,
        connected=bool(cfg.refresh_token),
        connected_email=cfg.connected_email,
        client_id=cfg.client_id,
        has_client_secret=bool(cfg.client_secret),
        root_folder_id=cfg.root_folder_id,
        last_error=cfg.last_error,
    )


@router.get("/drive/auth-url")
def get_drive_auth_url(request: Request, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cfg = get_or_create_drive_config(db)
    if not cfg.client_id or not cfg.client_secret:
        raise HTTPException(status_code=400, detail="Primero guarda el Client ID y Client Secret")
    base = str(request.base_url).rstrip("/")
    redirect_uri = f"{base}/api/admin/drive/callback"
    return {"auth_url": build_auth_url(cfg, redirect_uri, make_oauth_state()), "redirect_uri": redirect_uri}


@router.get("/drive/callback", response_class=HTMLResponse)
def drive_oauth_callback(
    request: Request,
    code: str = "",
    error: str = "",
    state: str = "",
    db: Session = Depends(get_db),
):
    # Google llama sin sesión. Gmail usa su state guardado; Drive, uno firmado.
    if not verify_oauth_state(state) and state:
        email_cfg = get_or_create_email_config(db)
        if not email_cfg.gmail_oauth_state or state != email_cfg.gmail_oauth_state:
            return "<h3>La solicitud de autorización Gmail expiró. Vuelve al panel e inténtalo otra vez.</h3>"
        if error or not code:
            email_cfg.gmail_oauth_state = ""
            db.commit()
            return f"<h3>Google no autorizó el envío por Gmail: {html_escape(error or 'sin código')}</h3>"
        oauth_cfg = db.query(DriveConfig).filter(DriveConfig.id == 1).first()
        if not oauth_cfg:
            return "<h3>Falta la configuración OAuth de Google.</h3>"
        redirect_uri = f"{str(request.base_url).rstrip('/')}/api/admin/drive/callback"
        try:
            connected_email = exchange_gmail_code(db, email_cfg, oauth_cfg, code, redirect_uri)
        except Exception as exc:
            db.rollback()
            return f"<h3>No se pudo conectar Gmail: {html_escape(str(exc))}</h3>"
        return f"""
        <html><body style="font-family:sans-serif;background:#09090b;color:#f4f4f5;display:flex;align-items:center;justify-content:center;height:100vh;">
          <div style="text-align:center;border:1px solid #27272a;padding:32px;border-radius:16px;background:#18181b;">
            <h2 style="color:#34d399;">✓ Gmail conectado</h2>
            <p>{html_escape(connected_email or '')} ya puede enviar desde el panel.</p>
            <p>Puedes cerrar esta pestaña y volver a Correos.</p>
          </div>
        </body></html>
        """
    if not verify_oauth_state(state):
        return HTMLResponse(
            "<h3>Enlace vencido o no válido. Vuelve a conectar Google Drive desde el panel.</h3>", status_code=400
        )
    if error or not code:
        return f"<h3>Error conectando Google Drive: {html.escape(error or 'sin código')}</h3>"
    cfg = get_or_create_drive_config(db)
    base = str(request.base_url).rstrip("/")
    redirect_uri = f"{base}/api/admin/drive/callback"
    try:
        exchange_code_for_tokens(db, cfg, code, redirect_uri)
    except Exception:
        logger.exception("Falló la conexión con Google Drive")
        return "<h3>No se pudo conectar. Revisa el Client ID y el Client Secret en el panel.</h3>"
    return """
    <html><body style="font-family:sans-serif;background:#09090b;color:#f4f4f5;display:flex;align-items:center;justify-content:center;height:100vh;">
      <div style="text-align:center;border:1px solid #27272a;padding:32px;border-radius:16px;background:#18181b;">
        <h2 style="color:#34d399;">✓ Google Drive conectado</h2>
        <p>Ya puedes cerrar esta pestaña y volver a tu panel de Galerías.</p>
      </div>
    </body></html>
    """


@router.post("/drive/disconnect")
def disconnect_drive(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cfg = get_or_create_drive_config(db)
    cfg.refresh_token = ""
    cfg.access_token = ""
    cfg.connected_email = ""
    cfg.enabled = False
    db.commit()
    return {"disconnected": True}


# --- EMAIL SYSTEM ---
@router.get("/email/gmail/auth-url")
def get_gmail_auth_url(request: Request, db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    email_cfg = get_or_create_email_config(db)
    if not email_cfg.sender_email.strip():
        raise HTTPException(status_code=400, detail="Guarda primero el correo remitente")
    oauth_cfg = get_or_create_drive_config(db)
    if not oauth_cfg.client_id or not oauth_cfg.client_secret:
        raise HTTPException(status_code=400, detail="Primero configura el Client ID y Client Secret de Google en Galerías → Google Drive")
    state = secrets.token_urlsafe(32)
    email_cfg.gmail_oauth_state = state
    db.commit()
    base = str(request.base_url).rstrip("/")
    redirect_uri = f"{base}/api/admin/drive/callback"
    return {"auth_url": build_gmail_auth_url(oauth_cfg, redirect_uri, state, email_cfg.sender_email.strip())}


@router.post("/email/gmail/disconnect")
def disconnect_gmail(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cfg = get_or_create_email_config(db)
    cfg.gmail_access_token = ""
    cfg.gmail_refresh_token = ""
    cfg.gmail_connected_email = ""
    cfg.gmail_oauth_state = ""
    db.commit()
    return {"disconnected": True}


@router.get("/email-config", response_model=EmailConfigOut)
def read_email_config(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    cfg = get_or_create_email_config(db)
    return EmailConfigOut(
        smtp_host=cfg.smtp_host,
        smtp_port=cfg.smtp_port,
        sender_name=cfg.sender_name,
        sender_email=cfg.sender_email,
        has_app_password=bool(cfg.app_password.strip()),
        service_policies=cfg.service_policies,
        enabled=cfg.enabled,
        last_error=cfg.last_error,
        gmail_connected=bool(cfg.gmail_refresh_token),
        gmail_connected_email=cfg.gmail_connected_email,
    )


@router.put("/email-config", response_model=EmailConfigOut)
def update_email_config(
    payload: EmailConfigUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cfg = get_or_create_email_config(db)
    cfg.smtp_host = payload.smtp_host.strip() or "smtp.gmail.com"
    cfg.smtp_port = payload.smtp_port or 587
    cfg.sender_name = payload.sender_name.strip() or business.profile(db).name
    cfg.sender_email = payload.sender_email.strip()
    if payload.app_password is not None and payload.app_password.strip():
        app_password = payload.app_password.strip().replace(" ", "")
        if len(app_password) != 16:
            raise HTTPException(
                status_code=400,
                detail="La contraseña de aplicación de Google debe tener 16 caracteres. Pégala completa, sin espacios.",
            )
        cfg.app_password = app_password
    cfg.service_policies = payload.service_policies.strip()
    cfg.enabled = payload.enabled
    db.commit()
    db.refresh(cfg)
    return EmailConfigOut(
        smtp_host=cfg.smtp_host,
        smtp_port=cfg.smtp_port,
        sender_name=cfg.sender_name,
        sender_email=cfg.sender_email,
        has_app_password=bool(cfg.app_password.strip()),
        service_policies=cfg.service_policies,
        enabled=cfg.enabled,
        last_error=cfg.last_error,
        gmail_connected=bool(cfg.gmail_refresh_token),
        gmail_connected_email=cfg.gmail_connected_email,
    )


@router.get("/message-content-settings", response_model=MessageContentSettingsOut)
def get_message_content_settings_endpoint(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    get_or_create_message_content_settings(db)
    return read_message_content_settings(db)


@router.put("/message-content-settings", response_model=MessageContentSettingsOut)
def update_message_content_settings_endpoint(
    payload: MessageContentSettingsUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = get_or_create_message_content_settings(db)
    templates = default_email_templates()
    if len(payload.email_templates) > 30:
        raise HTTPException(status_code=400, detail="Puedes guardar hasta 30 plantillas de correo")
    for key, incoming in payload.email_templates.items():
        if not re.fullmatch(r"[a-z0-9_]{2,60}", key):
            raise HTTPException(status_code=400, detail="El identificador de la plantilla solo admite letras minúsculas, números y guion bajo")
        subject = incoming.get("subject", "")
        body = incoming.get("body", "")
        label = (incoming.get("label") or key.replace("_", " ").title()).strip()
        if not subject.strip() or not body.strip() or len(subject) > 500 or len(body) > 20000 or len(label) > 100:
            raise HTTPException(status_code=400, detail="El asunto admite hasta 500 caracteres y cada correo hasta 20.000")
        templates[key] = {"label": label, "subject": subject, "body": body}
    fallbacks = default_ai_fallbacks()
    for key in fallbacks:
        value = payload.ai_fallback.get(key, fallbacks[key])
        if not value.strip() or len(value) > 5000:
            raise HTTPException(status_code=400, detail="Cada respuesta de respaldo debe tener entre 1 y 5.000 caracteres")
        fallbacks[key] = value.strip()
    if len(payload.ai_guidance) > 15000:
        raise HTTPException(status_code=400, detail="Las indicaciones adicionales admiten hasta 15.000 caracteres")
    row.email_templates_json = json.dumps(templates, ensure_ascii=False)
    row.ai_fallback_json = json.dumps(fallbacks, ensure_ascii=False)
    row.ai_guidance = payload.ai_guidance.strip()
    row.appointment_email_enabled = payload.appointment_email_enabled
    db.commit()
    return read_message_content_settings(db)


@router.post("/emails/send", response_model=EmailLogOut)
def send_admin_email(
    payload: EmailSendRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    try:
        return send_email_smtp(
            db,
            to_email=payload.to_email,
            to_name=payload.to_name,
            client_id=payload.client_id,
            subject=payload.subject,
            body=payload.body,
            template_used=payload.template_used,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/emails/test", response_model=EmailLogOut)
def send_test_email(
    draft: EmailTestDraft | None = None,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cfg = draft_email_config(db, **draft.model_dump()) if draft else get_or_create_email_config(db)
    if not cfg.sender_email.strip():
        raise HTTPException(status_code=400, detail="Primero escribe tu correo remitente")
    try:
        return send_email_smtp(
            db,
            to_email=cfg.sender_email,
            to_name=cfg.sender_name,
            subject=f"Prueba de correo — {business.profile(db).name}",
            body=(
                f"¡Hola! Esta es una prueba exitosa desde tu servidor {business.profile(db).name}.\n\n"
                "Ya puedes enviar enlaces de galerías, seguimientos y políticas de servicio."
            ),
            template_used="test",
            cfg=cfg,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/emails/logs", response_model=list[EmailLogOut])
def list_email_logs(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return db.query(EmailLog).order_by(EmailLog.id.desc()).limit(50).all()


@router.get("/knowledge", response_model=KnowledgeOverviewOut)
def get_knowledge_overview(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return KnowledgeOverviewOut(
        entries=knowledge.list_entries(db),
        unanswered=knowledge.list_unanswered(db, status="pending"),
    )


@router.post("/knowledge", response_model=KnowledgeEntryOut)
def create_knowledge_entry(
    payload: KnowledgeEntryIn,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    return knowledge.create_entry(
        db,
        kind=payload.kind,
        title=payload.title,
        content=payload.content,
        keywords=payload.keywords,
        is_active=payload.is_active,
    )


@router.put("/knowledge/{entry_id}", response_model=KnowledgeEntryOut)
def update_knowledge_entry(
    entry_id: int,
    payload: KnowledgeEntryIn,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = knowledge.update_entry(
        db,
        entry_id,
        kind=payload.kind,
        title=payload.title,
        content=payload.content,
        keywords=payload.keywords,
        is_active=payload.is_active,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Entrada de conocimiento no encontrada")
    return row


@router.delete("/knowledge/{entry_id}")
def delete_knowledge_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    if not knowledge.delete_entry(db, entry_id):
        raise HTTPException(status_code=404, detail="Entrada de conocimiento no encontrada")
    return {"ok": True}


@router.post("/knowledge/unanswered/{question_id}/answer", response_model=UnansweredQuestionOut)
def answer_unanswered_question(
    question_id: int,
    payload: UnansweredAnswerRequest,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = knowledge.answer_unanswered(
        db,
        question_id,
        answer=payload.answer,
        save_to_kb=payload.save_to_kb,
        keywords=payload.keywords,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    return row


@router.post("/knowledge/unanswered/{question_id}/dismiss", response_model=UnansweredQuestionOut)
def dismiss_unanswered_question(
    question_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = knowledge.dismiss_unanswered(db, question_id)
    if not row:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    return row


@router.get("/reminders/config", response_model=ReminderConfigOut)
def get_reminder_config(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return reminders.get_config(db)


@router.put("/reminders/config", response_model=ReminderConfigOut)
def update_reminder_config(
    payload: ReminderConfigIn,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    return reminders.update_config(
        db,
        appointment_enabled=payload.appointment_enabled,
        hours_before=payload.hours_before,
        balance_enabled=payload.balance_enabled,
    )


@router.post("/reminders/run", response_model=ReminderRunOut)
def run_reminders_now(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return reminders.run_due_reminders(db)


@router.get("/reviews", response_model=list[ReviewOut])
def list_admin_reviews(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return followup.list_reviews(db)


@router.post("/reviews/{review_id}/approve", response_model=ReviewOut)
def approve_admin_review(
    review_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = followup.approve_review(db, review_id)
    if not row:
        raise HTTPException(status_code=404, detail="Opinión no encontrada")
    return row


@router.post("/reviews/{review_id}/reject", response_model=ReviewOut)
def reject_admin_review(
    review_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    row = followup.reject_review(db, review_id)
    if not row:
        raise HTTPException(status_code=404, detail="Opinión no encontrada")
    return row


@router.get("/sales-funnel", response_model=SalesFunnelOut)
def get_sales_funnel(
    cold_hours: int = 48,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max(1, cold_hours))
    convs = (
        db.query(Conversation)
        .filter(Conversation.blocked.is_(False))
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    items: list[SalesFunnelItem] = []
    cold_chats: list[SalesFunnelItem] = []
    for c in convs:
        stage = c.sales_stage or "nuevo"
        updated = c.updated_at if c.updated_at.tzinfo else c.updated_at.replace(tzinfo=timezone.utc)
        is_cold = stage in ("nuevo", "interesado", "cotizado") and updated <= cutoff
        item = SalesFunnelItem(
            id=c.id,
            contact_name=c.contact_name or c.phone or f"Chat #{c.id}",
            phone=c.phone or "",
            channel=c.channel or "web",
            sales_stage=stage,
            updated_at=updated,
            cold=is_cold,
        )
        items.append(item)
        if is_cold:
            cold_chats.append(item)
    return SalesFunnelOut(items=items, cold_chats=cold_chats)


@router.get("/business-stats", response_model=BusinessStatsOut)
def get_business_stats(db: Session = Depends(get_db), _: str = Depends(verify_admin_token)):
    return business_stats.compute_business_stats(db)


@router.put("/clients/{client_id}/privacy", response_model=ClientPrivacyOut)
def update_client_privacy(
    client_id: int,
    payload: ClientPrivacyIn,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    cl = privacy.set_marketing_opt_in(db, client_id, payload.marketing_opt_in)
    if not cl:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return ClientPrivacyOut(client_id=cl.id, marketing_opt_in=bool(cl.marketing_opt_in))


@router.get("/clients/{client_id}/export")
def export_client_privacy_data(
    client_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    data = privacy.export_client_data(db, client_id)
    if not data:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return data


@router.delete("/clients/{client_id}/erase")
def erase_client_privacy_data(
    client_id: int,
    db: Session = Depends(get_db),
    _: str = Depends(verify_admin_token),
):
    if not privacy.erase_client_data(db, client_id):
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return {"ok": True}
