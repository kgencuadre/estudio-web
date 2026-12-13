"""Fotos del catálogo de productos y servicios."""
from pathlib import Path

from PIL import Image
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import Package
from backend.services import business

MAX_PHOTO_BYTES = 10 * 1024 * 1024
PHOTO_SIZE = 1200


def photo_path(package_id: int) -> Path:
    return Path(settings.UPLOAD_DIR) / "catalogo" / f"{package_id}.jpg"


def save_photo(db: Session, package: Package, content: bytes) -> Package:
    """Guarda la foto como JPEG de PHOTO_SIZE como máximo. ValueError si no es una imagen válida."""
    if not content or len(content) > MAX_PHOTO_BYTES:
        raise ValueError("La foto debe pesar menos de 10 MB.")
    image = business.open_image(content)
    image.thumbnail((PHOTO_SIZE, PHOTO_SIZE))
    flat = Image.new("RGB", image.size, "white")
    flat.paste(image, mask=image.getchannel("A"))
    target = photo_path(package.id)
    target.parent.mkdir(parents=True, exist_ok=True)
    flat.save(target, "JPEG", quality=85)
    package.photo_file = str(target.stat().st_mtime_ns)
    db.commit()
    db.refresh(package)
    return package


def delete_photo(package_id: int) -> None:
    photo_path(package_id).unlink(missing_ok=True)
