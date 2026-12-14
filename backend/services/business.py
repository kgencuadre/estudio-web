"""Perfil del negocio: nombre, rubro, marca, dirección, horario, moneda, zona y contacto.

Todo lo que necesite uno de estos datos lo pide aquí. Los valores de config.py y .env
solo sirven mientras el dueño no los haya guardado.
"""
import logging
from dataclasses import dataclass
from datetime import date, datetime
from io import BytesIO
from pathlib import Path
from zoneinfo import ZoneInfo

from PIL import Image
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import SessionLocal
from backend.models import SiteSettings

logger = logging.getLogger(__name__)

DEFAULT_RUBRO = "fotografia"
DEFAULT_TIMES = "10:00, 11:00, 12:00, 15:00, 16:00, 17:00"
DEFAULT_WEEKDAYS = "1,2,3,4,5,6,7"
DEFAULT_BRAND_COLOR = "#fbbf24"
LOGO_SIZE = 512
MAX_LOGO_BYTES = 5 * 1024 * 1024
MAX_LOGO_PIXELS = 40_000_000


@dataclass(frozen=True)
class Profile:
    name: str
    rubro: str
    logo_url: str
    brand_color: str
    address: str
    location_text: str
    currency: str
    timezone: str
    country: str
    contact_phone: str
    contact_email: str
    booking_times: str
    booking_weekdays: str


def _read(db: Session) -> Profile:
    return _from(db.get(SiteSettings, 1) or SiteSettings())


def _from(cfg: SiteSettings) -> Profile:
    return Profile(
        name=cfg.studio_name or settings.STUDIO_NAME,
        rubro=cfg.rubro or settings.RUBRO or DEFAULT_RUBRO,
        logo_url=f"/api/business/logo?v={cfg.logo_file}" if cfg.logo_file else "",
        brand_color=cfg.brand_color or DEFAULT_BRAND_COLOR,
        address=cfg.address or "",
        location_text=cfg.location_text or "",
        currency=cfg.currency or settings.CURRENCY,
        timezone=cfg.timezone or settings.CALENDAR_TIMEZONE,
        country=cfg.country or "",
        contact_phone=cfg.contact_phone or "",
        contact_email=cfg.contact_email or "",
        booking_times=cfg.booking_times or DEFAULT_TIMES,
        booking_weekdays=cfg.booking_weekdays or DEFAULT_WEEKDAYS,
    )


def profile(db: Session | None = None) -> Profile:
    if db is not None:
        return _read(db)
    try:
        with SessionLocal() as own:
            return _read(own)
    except (OperationalError, ProgrammingError):  # base recién creada, aún sin tablas
        logger.warning("No se pudo leer el perfil del negocio; se usan los valores iniciales.", exc_info=True)
        return _from(SiteSettings())


def zone(db: Session | None = None) -> ZoneInfo:
    return ZoneInfo(profile(db).timezone)


def now(db: Session | None = None) -> datetime:
    return datetime.now(zone(db))


def today(db: Session | None = None) -> date:
    return now(db).date()


def logo_path() -> Path:
    return Path(settings.UPLOAD_DIR) / "marca" / "logo.png"


def save_logo(db: Session, content: bytes) -> Profile:
    """Guarda el logo como PNG cuadrado como máximo de LOGO_SIZE. ValueError si no es imagen."""
    if not content or len(content) > MAX_LOGO_BYTES:
        raise ValueError("El logo debe pesar menos de 5 MB.")
    image = open_image(content)
    image.thumbnail((LOGO_SIZE, LOGO_SIZE))
    target = logo_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, "PNG")
    cfg = db.get(SiteSettings, 1)
    if not cfg:
        cfg = SiteSettings(id=1)
        db.add(cfg)
    cfg.logo_file = str(int(target.stat().st_mtime_ns))
    db.commit()
    return _read(db)


def open_image(content: bytes) -> Image.Image:
    """Imagen subida por el dueño, en RGBA. ValueError si no es imagen o es demasiado grande."""
    try:
        with Image.open(BytesIO(content)) as source:
            if source.width * source.height > MAX_LOGO_PIXELS:
                raise ValueError("Esa imagen es demasiado grande.")
            image = source.convert("RGBA")
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Ese archivo no es una imagen válida.") from exc
    return image
