import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import IntegrityError

from backend.errors import validation_error_handler
from backend.file_headers import add_file_safety_headers
from backend.config import BASE_DIR, settings
from backend.database import SessionLocal, engine
from backend.migrations import apply_migrations
from backend.models import ExternalCalendarFeed, Package, SiteSettings
from backend.routers import admin, calendar, chat, instagram, passkeys, public, whatsapp, client_portal, system, payments
from backend.services.automations import ensure_default_workflows
from backend.services.galleries import cleanup_expired_galleries, notify_expiring_galleries
from backend.services.page_meta import render_page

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
    apply_migrations(engine)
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

app.add_exception_handler(RequestValidationError, validation_error_handler)
app.middleware("http")(add_file_safety_headers)


@app.exception_handler(IntegrityError)
def integrity_error_handler(_: Request, exc: IntegrityError):
    logger.warning("Datos rechazados por la base: %s", exc.orig)
    return JSONResponse(status_code=409, content={"detail": "Referencia o dato no válido."})


app.include_router(public.router)
app.include_router(chat.router)
app.include_router(whatsapp.router)
app.include_router(instagram.router)
app.include_router(admin.router)
app.include_router(payments.router)
app.include_router(calendar.router)
app.include_router(passkeys.router)
app.include_router(client_portal.router)
app.include_router(system.router)

# uploads/ no se publica: las fotos salen solo por /api/photos con enlace firmado.
# La excepción son las imágenes del chat (nombre al azar), en su propia carpeta.
CHAT_UPLOADS = Path(settings.UPLOAD_DIR) / "chat"
CHAT_UPLOADS.mkdir(parents=True, exist_ok=True)
app.mount("/uploads/chat", StaticFiles(directory=str(CHAT_UPLOADS)), name="chat-uploads")


def _app_manifest(label: str, start_url: str, scope: str) -> JSONResponse:
    """Datos para instalar la web como app, con el nombre del negocio de los ajustes."""
    with SessionLocal() as db:
        site_cfg = db.get(SiteSettings, 1)
        name = (site_cfg.studio_name if site_cfg else "") or settings.STUDIO_NAME
    return JSONResponse({
        "id": start_url,
        "name": f"{label} {name}".strip(),
        "short_name": label or name[:18],
        "start_url": start_url,
        "scope": scope,
        "display": "standalone",
        "background_color": "#09090b",
        "theme_color": "#09090b",
        "icons": [
            {"src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        ],
    }, headers={"Cache-Control": "no-cache"})


@app.get("/manifest.webmanifest", include_in_schema=False)
def get_web_manifest():
    return _app_manifest("", "/admin?tab=dashboard", "/")


@app.get("/chat.webmanifest", include_in_schema=False)
def get_chat_manifest():
    return _app_manifest("Chat", "/chat", "/chat")


@app.get("/admin-chat.webmanifest", include_in_schema=False)
def get_admin_chat_manifest():
    return _app_manifest("Bandeja", "/admin-chat", "/")


# Va después de todas las rutas: sin esto, /api/loquesea devolvería la web.
@app.api_route("/api", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
@app.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
def unknown_api_route(path: str = ""):
    return JSONResponse({"detail": "Esa dirección de la API no existe."}, status_code=404)


FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

    def _page(request: Request, template: str, path: str):
        page = FRONTEND_DIST / template
        with SessionLocal() as db:
            return render_page(db, page if page.exists() else FRONTEND_DIST / "index.html", path, str(request.base_url))

    @app.get("/chat", include_in_schema=False)
    def serve_chat_app(request: Request):
        return _page(request, "chat.html", "chat")

    @app.get("/admin-chat", include_in_schema=False)
    def serve_admin_chat_app(request: Request):
        response = _page(request, "admin-chat.html", "admin-chat")
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        return response

    # La pantalla sin conexión es un archivo suelto: sin esta ruta saldría la web entera.
    @app.get("/offline.html", include_in_schema=False)
    def serve_offline():
        return FileResponse(FRONTEND_DIST / "offline.html")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str, request: Request):
        # La ruta viene del visitante: solo se sirven archivos que queden dentro de dist/.
        root = FRONTEND_DIST.resolve()
        try:
            candidate = (root / full_path).resolve()
            servible = candidate.is_relative_to(root) and candidate.is_file()
        except (OSError, ValueError):
            servible = False
        if servible and candidate.suffix != ".html":
            return FileResponse(candidate)
        return _page(request, "index.html", full_path)
