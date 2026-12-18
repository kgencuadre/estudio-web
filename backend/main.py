import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import IntegrityError

from backend.services import business, calendar_sync, modules, rubros
from backend.errors import validation_error_handler
from backend.file_headers import add_file_safety_headers
from backend.config import BASE_DIR, settings
from backend.database import SessionLocal, engine
from backend.migrations import apply_migrations
from backend.models import ExternalCalendarFeed, Package
from backend.routers import app_v1, admin, board, calls, inbox, calendar, chat, contracts, coupons, expenses, instagram, passkeys, public, questionnaires, whatsapp, client_portal, system, payments, orders, team, setup, quick_replies, auto_messages, chat_care, funnel
from backend.services.automations import ensure_default_workflows
from backend.services.board import ensure_columns
from backend.services.galleries import cleanup_expired_galleries, notify_expiring_galleries
from backend.services.page_meta import render_page

logger = logging.getLogger(__name__)


def _seed_initial_data() -> None:
    db = SessionLocal()
    try:
        # Cargar el rubro siempre: un archivo mal escrito debe fallar al arrancar.
        rubro = rubros.load(business.profile(db).rubro)
        if db.query(Package).count() == 0:
            db.add_all(
                [
                    Package(
                        name=item.name,
                        description=item.description,
                        price=item.price,
                        deliverables=item.includes,
                        is_popular=item.popular,
                        is_active=True,
                    )
                    for item in rubro.services
                ]
            )
            db.commit()

        ensure_default_workflows(db)
        ensure_columns(db)
    finally:
        db.close()


async def _background_tasks(db) -> None:
    """Un módulo apagado no avisa, no borra ni importa nada."""
    on = modules.enabled(db)
    if on["galerias"]:
        await notify_expiring_galleries(db)
        cleanup_expired_galleries(db)
    if on["agenda"]:
        calendar_sync.sync_all_ics_feeds(db)
    try:
        from backend.routers.system import _backup_paths
        from scripts.respaldo import leer_config, respaldo_programado_si_toca

        origen, backup_dir, db_path = _backup_paths()
        cfg = leer_config(backup_dir)
        respaldo_programado_si_toca(
            origen,
            backup_dir,
            db_path=db_path,
            uploads_dir=origen / "uploads",
            cada_horas=cfg["schedule_hours"],
            mantener=cfg["keep"],
        )
    except Exception:
        logger.exception("Falló el respaldo programado")


async def _gallery_expiration_worker():
    while True:
        try:
            db = SessionLocal()
            try:
                await _background_tasks(db)
            finally:
                db.close()
        except Exception:
            logger.exception("Falló el proceso de galerías")
        await asyncio.sleep(900)  # cada 15 minutos


@asynccontextmanager
async def lifespan(_: FastAPI):
    apply_migrations(engine)
    _seed_initial_data()
    task = asyncio.create_task(_gallery_expiration_worker())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(title="API del negocio", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)

app.add_exception_handler(RequestValidationError, validation_error_handler)
app.middleware("http")(add_file_safety_headers)
app.middleware("http")(modules.block_disabled)


@app.exception_handler(IntegrityError)
def integrity_error_handler(_: Request, exc: IntegrityError):
    logger.warning("Datos rechazados por la base: %s", exc.orig)
    return JSONResponse(status_code=409, content={"detail": "Referencia o dato no válido."})


app.include_router(public.router)
app.include_router(chat.router)
app.include_router(calls.router)
app.include_router(whatsapp.router)
app.include_router(instagram.router)
app.include_router(inbox.router)
app.include_router(quick_replies.router)
app.include_router(auto_messages.router)
app.include_router(chat_care.router)
app.include_router(admin.router)
app.include_router(payments.router)
app.include_router(expenses.router)
app.include_router(coupons.admin_router)
app.include_router(coupons.public_router)
app.include_router(orders.router)
app.include_router(orders.public_router)
app.include_router(contracts.admin_router)
app.include_router(contracts.public_router)
app.include_router(questionnaires.admin_router)
app.include_router(questionnaires.public_router)
app.include_router(board.router)
app.include_router(team.router)
app.include_router(setup.router)
app.include_router(calendar.router)
app.include_router(passkeys.router)
app.include_router(client_portal.router)
app.include_router(system.router)
app.include_router(app_v1.router)
app.include_router(app_v1.admin_router)
app.include_router(funnel.router)

# uploads/ no se publica: las fotos salen solo por /api/photos con enlace firmado.
# La excepción son las imágenes del chat (nombre al azar), en su propia carpeta.
CHAT_UPLOADS = Path(settings.UPLOAD_DIR) / "chat"
CHAT_UPLOADS.mkdir(parents=True, exist_ok=True)
app.mount("/uploads/chat", StaticFiles(directory=str(CHAT_UPLOADS)), name="chat-uploads")


def _app_manifest(label: str, start_url: str, scope: str) -> JSONResponse:
    """Datos para instalar la web como app, con el nombre del negocio de los ajustes."""
    with SessionLocal() as db:
        name = business.profile(db).name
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


class _ImmutableAssets(StaticFiles):
    """Activos con hash de Vite: cacheables un año sin revalidar."""

    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", _ImmutableAssets(directory=str(FRONTEND_DIST / "assets")), name="assets")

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
