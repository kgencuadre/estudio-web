import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from backend.config import BASE_DIR, settings
from backend.database import Base, SessionLocal, engine
from backend.models import ExternalCalendarFeed, Package, SiteSettings
from backend.routers import admin, calendar, chat, instagram, passkeys, public, whatsapp, client_portal, system
from backend.services.automations import ensure_default_workflows
from backend.services.galleries import cleanup_expired_galleries, notify_expiring_galleries

logger = logging.getLogger(__name__)


def _seed_initial_data() -> None:
    db = SessionLocal()
    try:
        if db.query(Package).count() == 0:
            db.add_all(
                [
                    Package(
                        name="5 Fotografías",
                        description="Plan básico para cumpleaños o book en estudio",
                        price=40000.0,
                        deliverables="1 hora de sesión, 5 fotos editadas en alta resolución, 1 cambio de ropa",
                        is_active=True,
                    ),
                    Package(
                        name="10 Fotografías",
                        description="El plan más elegido para cumpleaños o book en estudio",
                        price=50000.0,
                        deliverables="1 hora de sesión, 10 fotos editadas en alta resolución, 1 cambio de ropa",
                        is_active=True,
                    ),
                    Package(
                        name="20 Fotografías",
                        description="Plan completo con más variedad y entrega prioritaria",
                        price=60000.0,
                        deliverables="1 hora de sesión, 20 fotos editadas en alta resolución, 2 cambios de ropa, entrega prioritaria",
                        is_active=True,
                    ),
                ]
            )
            db.commit()

        ensure_default_workflows(db)
    finally:
        db.close()


def _run_sqlite_migrations() -> None:
    if not settings.DATABASE_URL.startswith("sqlite"):
        return
    with engine.begin() as conn:
        gal_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(galleries)"))}
        if "drive_folder_id" not in gal_cols:
            conn.execute(text("ALTER TABLE galleries ADD COLUMN drive_folder_id VARCHAR(200) DEFAULT ''"))
        if "expires_at" not in gal_cols:
            conn.execute(text("ALTER TABLE galleries ADD COLUMN expires_at DATETIME NULL"))
        if "access_pin" not in gal_cols:
            conn.execute(text("ALTER TABLE galleries ADD COLUMN access_pin VARCHAR(20) DEFAULT ''"))
        if "expiry_notified_at" not in gal_cols:
            conn.execute(text("ALTER TABLE galleries ADD COLUMN expiry_notified_at DATETIME NULL"))
        pkg_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(packages)"))}
        if "is_popular" not in pkg_cols:
            conn.execute(text("ALTER TABLE packages ADD COLUMN is_popular BOOLEAN DEFAULT 0"))
        cl_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(clients)"))}
        if "total_amount" not in cl_cols:
            conn.execute(text("ALTER TABLE clients ADD COLUMN total_amount FLOAT DEFAULT 0.0"))
        ph_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(photos)"))}
        if "storage_type" not in ph_cols:
            conn.execute(text("ALTER TABLE photos ADD COLUMN storage_type VARCHAR(20) DEFAULT 'local'"))
        if "drive_file_id" not in ph_cols:
            conn.execute(text("ALTER TABLE photos ADD COLUMN drive_file_id VARCHAR(200) DEFAULT ''"))
        if "is_client_favorite" not in ph_cols:
            conn.execute(text("ALTER TABLE photos ADD COLUMN is_client_favorite BOOLEAN DEFAULT 0"))
        conv_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(conversations)"))}
        appointment_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(appointments)"))}
        if "assigned_to" not in appointment_cols:
            conn.execute(text("ALTER TABLE appointments ADD COLUMN assigned_to VARCHAR(120) DEFAULT ''"))
        if "duration_minutes" not in appointment_cols:
            conn.execute(text("ALTER TABLE appointments ADD COLUMN duration_minutes INTEGER DEFAULT 60"))
        if "is_personal" not in appointment_cols:
            conn.execute(text("ALTER TABLE appointments ADD COLUMN is_personal BOOLEAN DEFAULT 0"))
        if "ics_uid" not in appointment_cols:
            conn.execute(text("ALTER TABLE appointments ADD COLUMN ics_uid VARCHAR(255) DEFAULT ''"))
        if "ics_source_id" not in appointment_cols:
            conn.execute(text("ALTER TABLE appointments ADD COLUMN ics_source_id INTEGER NULL"))
        if "ai_paused" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN ai_paused BOOLEAN DEFAULT 0"))
        if "contact_name" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN contact_name VARCHAR(120) DEFAULT ''"))
        if "is_archived" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN is_archived BOOLEAN DEFAULT 0"))
        if "is_starred" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN is_starred BOOLEAN DEFAULT 0"))
        if "labels_json" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN labels_json TEXT DEFAULT '[]'"))
        if "stage" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN stage VARCHAR(30) DEFAULT 'SALUDO'"))
        if "intent" not in conv_cols:
            conn.execute(text("ALTER TABLE conversations ADD COLUMN intent VARCHAR(30) DEFAULT 'NUEVO'"))
        ai_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(ai_config)"))}
        if "deepseek_api_key" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN deepseek_api_key TEXT DEFAULT ''"))
        if "claude_api_key" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN claude_api_key TEXT DEFAULT ''"))
        if "openai_api_key" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN openai_api_key TEXT DEFAULT ''"))
        if "openrouter_api_key" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN openrouter_api_key TEXT DEFAULT ''"))
        if "provider_priority" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN provider_priority TEXT DEFAULT '[\"gemini\",\"deepseek\",\"claude\",\"openai\"]'"))
        if "last_provider_used" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN last_provider_used VARCHAR(40) DEFAULT ''"))
        if "gemini_model" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN gemini_model VARCHAR(80) DEFAULT 'gemini-3.5-flash'"))
        if "deepseek_model" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN deepseek_model VARCHAR(80) DEFAULT 'deepseek-chat'"))
        if "claude_model" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN claude_model VARCHAR(80) DEFAULT 'claude-sonnet-4-20250514'"))
        if "openai_model" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN openai_model VARCHAR(80) DEFAULT 'gpt-4o-mini'"))
        if "openrouter_model" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN openrouter_model VARCHAR(120) DEFAULT 'openrouter/free'"))
        if "claude_ratelimit_json" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN claude_ratelimit_json TEXT DEFAULT '{}'"))
        if "provider_status_json" not in ai_cols:
            conn.execute(text("ALTER TABLE ai_config ADD COLUMN provider_status_json TEXT DEFAULT '{}'"))
        msg_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(messages)"))}
        if "external_id" not in msg_cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN external_id VARCHAR(120) DEFAULT ''"))
        if "attachment_url" not in msg_cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN attachment_url VARCHAR(500) DEFAULT ''"))
        if "attachment_type" not in msg_cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN attachment_type VARCHAR(40) DEFAULT ''"))
        ai_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(ai_config)"))}
        for col in ("identity", "conversation_flow", "studio_info", "limits", "examples"):
            if col not in ai_cols:
                conn.execute(text(f"ALTER TABLE ai_config ADD COLUMN {col} TEXT DEFAULT ''"))
        email_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(email_config)"))}
        for name, definition in (
            ("gmail_access_token", "TEXT DEFAULT ''"),
            ("gmail_refresh_token", "TEXT DEFAULT ''"),
            ("gmail_connected_email", "VARCHAR(180) DEFAULT ''"),
            ("gmail_oauth_state", "VARCHAR(100) DEFAULT ''"),
        ):
            if name not in email_cols:
                conn.execute(text(f"ALTER TABLE email_config ADD COLUMN {name} {definition}"))
        site_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(site_settings)"))}
        for name, definition in (
            ("hero_photo_id", "INTEGER NULL"),
            ("chat_button_label", "VARCHAR(100) DEFAULT 'Asistente de Paquetes'"),
            ("chat_greeting", "VARCHAR(500) DEFAULT ''"),
            ("chat_status_label", "VARCHAR(160) DEFAULT 'Asistente virtual'"),
            ("location_text", "VARCHAR(180) DEFAULT 'Santiago, Chile · Estudio fotográfico'"),
            ("hero_kicker", "VARCHAR(180) DEFAULT 'Fotografía Editorial • Eventos • Retratos'"),
            ("hero_title", "VARCHAR(180) DEFAULT 'Historias reales capturadas con luz, emoción y detalle.'"),
            ("hero_portfolio_cta", "VARCHAR(80) DEFAULT 'Explorar portfolio'"),
            ("hero_contact_cta", "VARCHAR(80) DEFAULT 'Consultar una sesión'"),
            ("hero_caption", "VARCHAR(180) DEFAULT ''"),
            ("process_title", "VARCHAR(180) DEFAULT 'Proceso de trabajo'"),
            ("process_items_json", "TEXT DEFAULT '[]'"),
            ("portfolio_title", "VARCHAR(180) DEFAULT 'Portafolio seleccionado'"),
            ("portfolio_description", "VARCHAR(500) DEFAULT 'Una muestra reciente de sesiones y coberturas.'"),
            ("instagram_url", "VARCHAR(500) DEFAULT 'https://www.instagram.com/kg.encuadre/'"),
            ("instagram_label", "VARCHAR(100) DEFAULT '@kg.encuadre'"),
            ("portfolio_empty_message", "VARCHAR(220) DEFAULT 'Aún no hay fotografías destacadas.'"),
            ("packages_title", "VARCHAR(180) DEFAULT 'Planes fotográficos'"),
            ("packages_description", "VARCHAR(500) DEFAULT 'Todos incluyen galería privada online para ver y descargar tus fotos.'"),
            ("packages_note", "VARCHAR(500) DEFAULT ''"),
            ("popular_package_label", "VARCHAR(100) DEFAULT 'Más elegido'"),
            ("package_cta_label", "VARCHAR(100) DEFAULT 'Elegir este paquete'"),
            ("faq_title", "VARCHAR(180) DEFAULT 'Preguntas frecuentes'"),
            ("faq_items_json", "TEXT DEFAULT '[]'"),
            ("booking_title", "VARCHAR(180) DEFAULT 'Solicita tu Sesión o Cotización'"),
            ("booking_description", "VARCHAR(500) DEFAULT 'Completa el formulario y me pondré en contacto contigo por WhatsApp o correo para confirmar disponibilidad.'"),
            ("booking_success_title", "VARCHAR(180) DEFAULT '¡Solicitud enviada con éxito!'"),
            ("booking_success_description", "VARCHAR(500) DEFAULT 'Te responderemos muy pronto para confirmar tu fecha.'"),
            ("booking_required_note", "VARCHAR(220) DEFAULT 'Los campos marcados con * son obligatorios.'"),
            ("booking_name_label", "VARCHAR(100) DEFAULT 'Nombre completo'"),
            ("booking_name_placeholder", "VARCHAR(180) DEFAULT 'Ej. Laura Gómez'"),
            ("booking_phone_label", "VARCHAR(100) DEFAULT 'Teléfono / WhatsApp'"),
            ("booking_phone_placeholder", "VARCHAR(100) DEFAULT '+56 9 ...'"),
            ("booking_email_label", "VARCHAR(100) DEFAULT 'Correo electrónico'"),
            ("booking_email_placeholder", "VARCHAR(180) DEFAULT 'laura@correo.com'"),
            ("booking_date_label", "VARCHAR(100) DEFAULT 'Fecha deseada'"),
            ("booking_package_label", "VARCHAR(100) DEFAULT 'Paquete de interés'"),
            ("booking_package_empty_label", "VARCHAR(120) DEFAULT 'Aún no decido / Consultar'"),
            ("booking_message_label", "VARCHAR(120) DEFAULT 'Cuéntame sobre tu sesión o evento'"),
            ("booking_message_placeholder", "VARCHAR(300) DEFAULT 'Lugar, cantidad de personas, estilo que buscas...'"),
            ("booking_submit_label", "VARCHAR(100) DEFAULT 'Enviar solicitud'"),
            ("contact_phone", "VARCHAR(80) DEFAULT ''"),
            ("contact_email", "VARCHAR(180) DEFAULT ''"),
            ("about_title", "VARCHAR(180) DEFAULT 'Sobre KG Encuadre'"),
            ("about_subtitle", "VARCHAR(300) DEFAULT ''"),
            ("about_body", "TEXT DEFAULT ''"),
            ("about_photo_id", "INTEGER NULL"),
            ("blog_intro", "VARCHAR(500) DEFAULT ''"),
            ("blog_title", "VARCHAR(180) DEFAULT 'Blog'"),
            ("nav_about_label", "VARCHAR(80) DEFAULT 'About'"),
            ("nav_blog_label", "VARCHAR(80) DEFAULT 'Blog'"),
            ("nav_portfolio_label", "VARCHAR(80) DEFAULT 'Portfolio'"),
            ("nav_client_label", "VARCHAR(80) DEFAULT 'Mis galerías'"),
            ("nav_contact_label", "VARCHAR(80) DEFAULT 'Contacto'"),
            ("home_blog_all_label", "VARCHAR(100) DEFAULT 'Ver todas las entradas'"),
            ("about_contact_cta_label", "VARCHAR(100) DEFAULT 'Consultar una sesión'"),
            ("about_blog_cta_label", "VARCHAR(100) DEFAULT 'Leer el blog'"),
            ("blog_back_label", "VARCHAR(100) DEFAULT 'Volver al blog'"),
            ("blog_more_label", "VARCHAR(100) DEFAULT 'Más entradas'"),
            ("blog_read_label", "VARCHAR(100) DEFAULT 'Leer artículo'"),
            ("blog_empty_label", "VARCHAR(220) DEFAULT 'Todavía no hay artículos publicados.'"),
            ("blog_error_label", "VARCHAR(220) DEFAULT 'No pudimos cargar las entradas en este momento.'"),
            ("blog_post_error_label", "VARCHAR(220) DEFAULT 'No pudimos abrir esta entrada.'"),
            ("booking_sending_label", "VARCHAR(100) DEFAULT 'Enviando...'"),
            ("chat_phone_label", "VARCHAR(100) DEFAULT 'WhatsApp opcional'"),
            ("chat_phone_placeholder", "VARCHAR(180) DEFAULT 'Tu WhatsApp (opcional, para enviarte info)'"),
            ("chat_input_placeholder", "VARCHAR(180) DEFAULT 'Pregunta por precios, fechas...'"),
            ("chat_loading_label", "VARCHAR(100) DEFAULT 'Escribiendo...'"),
            ("chat_error_message", "VARCHAR(220) DEFAULT 'Hubo un problema al conectar con el asistente. Intenta de nuevo.'"),
            ("chat_send_label", "VARCHAR(100) DEFAULT 'Enviar mensaje'"),
            ("chat_upload_title", "VARCHAR(160) DEFAULT 'Enviar imagen (máximo 10 MB antes de comprimir)'"),
            ("chat_fullpage_hint", "VARCHAR(220) DEFAULT 'Agrega este chat a tu pantalla de inicio desde el menú del navegador.'"),
        ):
            if name not in site_cols:
                conn.execute(text(f"ALTER TABLE site_settings ADD COLUMN {name} {definition}"))


def _run_pg_migrations():
    """create_all no modifica tablas existentes: aquí van los cambios de esquema repetibles."""
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE automation_runs ALTER COLUMN workflow_id DROP NOT NULL"))
        # Para columnas nuevas: ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...
        for table in Base.metadata.sorted_tables:
            for index in table.indexes:
                index.create(conn, checkfirst=True)


async def _gallery_expiration_worker():
    while True:
        try:
            db = SessionLocal()
            try:
                await notify_expiring_galleries(db)
                cleanup_expired_galleries(db)
                from backend.services.calendar_sync import sync_all_ics_feeds
                sync_all_ics_feeds(db)
            finally:
                db.close()
        except Exception:
            logger.exception("Falló el proceso de galerías")
        await asyncio.sleep(900)  # cada 15 minutos


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    _run_sqlite_migrations()
    _run_pg_migrations()
    db = SessionLocal()
    try:
        site_cfg = db.query(SiteSettings).filter(SiteSettings.id == 1).first()
        if site_cfg:
            settings.STUDIO_NAME = site_cfg.studio_name or settings.STUDIO_NAME
            settings.CURRENCY = site_cfg.currency or settings.CURRENCY
            settings.CALENDAR_TIMEZONE = site_cfg.timezone or settings.CALENDAR_TIMEZONE
    finally:
        db.close()
    _seed_initial_data()
    task = asyncio.create_task(_gallery_expiration_worker())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(title=f"{settings.STUDIO_NAME} - API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(IntegrityError)
def integrity_error_handler(_: Request, exc: IntegrityError):
    logger.warning("Datos rechazados por la base: %s", exc.orig)
    return JSONResponse(status_code=409, content={"detail": "Referencia o dato no válido."})


app.include_router(public.router)
app.include_router(chat.router)
app.include_router(whatsapp.router)
app.include_router(instagram.router)
app.include_router(admin.router)
app.include_router(calendar.router)
app.include_router(passkeys.router)
app.include_router(client_portal.router)
app.include_router(system.router)

# uploads/ no se publica: las fotos salen solo por /api/photos con enlace firmado.
# La excepción son las imágenes del chat (nombre al azar), en su propia carpeta.
CHAT_UPLOADS = Path(settings.UPLOAD_DIR) / "chat"
CHAT_UPLOADS.mkdir(parents=True, exist_ok=True)
app.mount("/uploads/chat", StaticFiles(directory=str(CHAT_UPLOADS)), name="chat-uploads")


@app.get("/manifest.webmanifest", include_in_schema=False)
def get_web_manifest():
    db = SessionLocal()
    try:
        site_cfg = db.query(SiteSettings).filter(SiteSettings.id == 1).first()
        name = (site_cfg.studio_name if site_cfg else "") or settings.STUDIO_NAME
        return JSONResponse({
            "name": name,
            "short_name": name[:18],
            "start_url": "/admin?tab=dashboard",
            "scope": "/",
            "display": "standalone",
            "background_color": "#09090b",
            "theme_color": "#09090b",
            "icons": [
                {"src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                {"src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            ],
        }, headers={"Cache-Control": "no-cache"})
    finally:
        db.close()

FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

    @app.get("/chat", include_in_schema=False)
    def serve_chat_app():
        chat_page = FRONTEND_DIST / "chat.html"
        return FileResponse(chat_page if chat_page.exists() else FRONTEND_DIST / "index.html")

    @app.get("/admin-chat", include_in_schema=False)
    def serve_admin_chat_app():
        chat_page = FRONTEND_DIST / "admin-chat.html"
        return FileResponse(
            chat_page if chat_page.exists() else FRONTEND_DIST / "index.html",
            headers={"Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache"},
        )

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        # La ruta viene del visitante: solo se sirven archivos que queden dentro de dist/.
        root = FRONTEND_DIST.resolve()
        try:
            candidate = (root / full_path).resolve()
            servible = candidate.is_relative_to(root) and candidate.is_file()
        except (OSError, ValueError):
            servible = False
        if servible:
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
