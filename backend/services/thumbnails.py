"""Copias livianas de las fotos de galería: la miniatura se crea al subir; lo demás, al pedirlo."""
import logging
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageOps

from backend.config import settings

# Lado mayor en píxeles de cada tamaño.
SIZES = {"thumb": 640, "view": 2048}
JPEG_QUALITY = 82
logger = logging.getLogger(__name__)


def _folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "miniaturas"


def cached_copy(filename: str, size: str) -> Path:
    return _folder() / f"{Path(filename).stem}_{size}.jpg"


def make_copy(data: bytes, filename: str, size: str) -> Path:
    """Reduce la foto, ya girada según la cámara, sin ampliar las pequeñas."""
    target = cached_copy(filename, size)
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(BytesIO(data)) as original:
        # Un JPEG grande se decodifica ya reducido: mucho más rápido.
        original.draft("RGB", (SIZES[size], SIZES[size]))
        image = ImageOps.exif_transpose(original).convert("RGB")
    image.thumbnail((SIZES[size], SIZES[size]))
    # Dos visitas a la vez no deben ver un archivo a medio escribir.
    partial = target.with_name(f"{target.stem}.{uuid4().hex}.parcial")
    image.save(partial, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    partial.replace(target)
    return target


def prepare_thumbnail(data: bytes, filename: str) -> None:
    """Al subir: si falla, la foto queda igual y la copia se intenta al pedirla."""
    try:
        make_copy(data, filename, "thumb")
    except (OSError, ValueError) as error:
        logger.warning("No se pudo preparar la miniatura de %s: %s", filename, error)


def delete_copies(filename: str) -> None:
    for size in SIZES:
        cached_copy(filename, size).unlink(missing_ok=True)
