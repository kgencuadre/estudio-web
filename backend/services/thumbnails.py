"""Copias livianas de las fotos de galería: la miniatura se crea al subir; lo demás, al pedirlo."""
import hashlib
import logging
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw, ImageOps

from backend.config import settings

# Lado mayor en píxeles de cada tamaño.
SIZES = {"thumb": 640, "view": 2048}
JPEG_QUALITY = 82
logger = logging.getLogger(__name__)


def _folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "miniaturas"


def cached_copy(filename: str, size: str) -> Path:
    return _folder() / f"{Path(filename).stem}_{size}.jpg"


def cached_watermarked_copy(filename: str, size: str, text: str) -> Path:
    digest = hashlib.sha256((text or "MUESTRA").encode("utf-8")).hexdigest()[:8]
    return _folder() / f"{Path(filename).stem}_{size}_wm_{digest}.jpg"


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


def make_watermarked_copy(data: bytes, filename: str, size: str, text: str) -> Path:
    """Genera una vista previa con marca de agua visible y diagonal."""
    label = (text or "MUESTRA").strip() or "MUESTRA"
    target = cached_watermarked_copy(filename, size, label)
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(BytesIO(data)) as original:
        original.draft("RGB", (SIZES[size], SIZES[size]))
        base = ImageOps.exif_transpose(original).convert("RGBA")
    base.thumbnail((SIZES[size], SIZES[size]))
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    w, h = base.size
    step_x = max(140, w // 3)
    step_y = max(90, h // 4)
    for y in range(20, h, step_y):
        for x in range(15, w, step_x):
            draw.text((x, y), label, fill=(255, 255, 255, 130))
            draw.line([(x, y + 14), (x + 60, y - 4)], fill=(255, 255, 255, 80), width=1)
    combined = Image.alpha_composite(base, overlay).convert("RGB")
    partial = target.with_name(f"{target.stem}.{uuid4().hex}.parcial")
    combined.save(partial, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    partial.replace(target)
    return target


def prepare_thumbnail(data: bytes, filename: str) -> None:
    """Al subir: si falla, la foto queda igual y la copia se intenta al pedirla."""
    try:
        make_copy(data, filename, "thumb")
    except (OSError, ValueError) as error:
        logger.warning("No se pudo preparar la miniatura de %s: %s", filename, error)


def delete_copies(filename: str) -> None:
    stem = Path(filename).stem
    for size in SIZES:
        cached_copy(filename, size).unlink(missing_ok=True)
    folder = _folder()
    if folder.exists():
        for wm_file in folder.glob(f"{stem}_*_wm_*.jpg"):
            wm_file.unlink(missing_ok=True)
