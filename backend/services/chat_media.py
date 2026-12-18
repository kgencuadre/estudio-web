from io import BytesIO
from pathlib import Path
import uuid

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from backend.config import settings

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_BYTES = 1_500_000
MAX_IMAGE_SIDE = 1600

# Tipo declarado → extensión y comienzo real del archivo: no basta con lo que diga el navegador.
FILE_TYPES = {
    "audio/webm": ("webm", lambda data: data.startswith(b"\x1aE\xdf\xa3")),
    "audio/ogg": ("ogg", lambda data: data.startswith(b"OggS")),
    "audio/mp4": ("m4a", lambda data: data[4:8] == b"ftyp"),
    "audio/x-m4a": ("m4a", lambda data: data[4:8] == b"ftyp"),
    "audio/mpeg": ("mp3", lambda data: data.startswith((b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"))),
    "application/pdf": ("pdf", lambda data: data.startswith(b"%PDF-")),
}


async def save_chat_image(upload: UploadFile) -> str:
    raw = await upload.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="La imagen original supera 10 MB")
    try:
        image = Image.open(BytesIO(raw))
        if image.format not in {"JPEG", "PNG", "WEBP"}:
            raise HTTPException(status_code=415, detail="Usa una imagen JPG, PNG o WebP")
        if image.width * image.height > 30_000_000:
            raise HTTPException(status_code=413, detail="La imagen tiene demasiados píxeles")
        image = ImageOps.exif_transpose(image).convert("RGB")
        image.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.Resampling.LANCZOS)
        output = BytesIO()
        quality = 84
        while True:
            output.seek(0)
            output.truncate(0)
            image.save(output, format="WEBP", quality=quality, method=6, optimize=True)
            if output.tell() <= MAX_IMAGE_BYTES or quality <= 48:
                break
            quality -= 8
        if output.tell() > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="No se pudo comprimir la imagen bajo 1,5 MB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=415, detail="El archivo no es una imagen válida") from exc

    return _store(output.getvalue(), "webp")


def _store(data: bytes, extension: str) -> str:
    folder = Path(settings.UPLOAD_DIR) / "chat"
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{extension}"
    (folder / filename).write_bytes(data)
    return f"/uploads/chat/{filename}"


async def save_chat_file(upload: UploadFile) -> tuple[str, str]:
    """Guarda una foto, un audio o un PDF y devuelve (dirección, tipo)."""
    mime = (upload.content_type or "").split(";")[0].strip().lower()
    if mime.startswith("image/"):
        return await save_chat_image(upload), "image/webp"
    if mime not in FILE_TYPES:
        raise HTTPException(status_code=415, detail="Solo se envían fotos, audios y PDF")
    data = await upload.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="El archivo supera 10 MB")
    extension, looks_right = FILE_TYPES[mime]
    if not looks_right(data):
        raise HTTPException(status_code=415, detail="El archivo no coincide con su tipo")
    return _store(data, extension), mime


# Tipos que la app puede mostrar en línea; cualquier otro baja como descarga.
INLINE_TYPES = frozenset({"image/webp", "image/jpeg", "image/png", *FILE_TYPES})


def resolve_stored(url: str) -> Path | None:
    """Ruta real de un adjunto guardado, o None si no está dentro de la carpeta de subidas del chat."""
    prefix = "/uploads/chat/"
    if not url.startswith(prefix):
        return None
    name = url[len(prefix):]
    if not name or "/" in name or "\\" in name or name.startswith("."):
        return None
    folder = (Path(settings.UPLOAD_DIR) / "chat").resolve()
    path = (folder / name).resolve()
    return path if path.parent == folder else None
