"""Archivos que suben a una galería: se aceptan por lo que contienen, no por su nombre."""
from io import BytesIO
from pathlib import Path
from typing import NamedTuple

from fastapi import HTTPException, UploadFile
from PIL import Image

MAX_PHOTO_BYTES = 50 * 1024 * 1024
MAX_VIDEO_BYTES = 500 * 1024 * 1024
MAX_PIXELS = 150_000_000

IMAGE_TYPES = {
    "JPEG": (".jpg", "image/jpeg"),
    "MPO": (".jpg", "image/jpeg"),  # JPEG de cámara o teléfono con una segunda imagen dentro
    "PNG": (".png", "image/png"),
    "WEBP": (".webp", "image/webp"),
    "GIF": (".gif", "image/gif"),
}
SAME_EXTENSION = {".jpg": {".jpg", ".jpeg"}, ".mp4": {".mp4", ".m4v"}}
# Marcas «ftyp» de video; HEIC y AVIF usan el mismo envoltorio y no son video.
VIDEO_BRANDS = {b"isom", b"iso2", b"iso4", b"iso5", b"iso6", b"mp41", b"mp42", b"avc1", b"M4V ", b"qt  "}


class SafeFile(NamedTuple):
    data: bytes
    name: str
    extension: str
    content_type: str


def _video_type(data: bytes) -> tuple[str, str] | None:
    if data[4:8] == b"ftyp" and data[8:12] in VIDEO_BRANDS:
        return (".mov", "video/quicktime") if data[8:12] == b"qt  " else (".mp4", "video/mp4")
    if data[:4] == b"\x1a\x45\xdf\xa3" and b"webm" in data[:64]:
        return ".webm", "video/webm"
    return None


def _image_type(data: bytes) -> tuple[str, str] | None:
    try:
        with Image.open(BytesIO(data)) as image:
            found = IMAGE_TYPES.get(image.format or "")
            if found is None or image.width * image.height > MAX_PIXELS:
                return None
            image.load()  # leerla entera descubre los archivos cortados
            return found
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        return None


def check_upload(upload: UploadFile) -> SafeFile:
    """Devuelve el archivo ya comprobado, o explica por qué no entra."""
    original = Path(upload.filename or "foto").name
    data = upload.file.read(MAX_VIDEO_BYTES + 1)
    video = _video_type(data)
    limit = MAX_VIDEO_BYTES if video else MAX_PHOTO_BYTES
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"«{original}» supera el máximo de {limit // (1024 * 1024)} MB.")
    found = video or _image_type(data)
    if found is None:
        raise HTTPException(
            status_code=415,
            detail=f"«{original}» no es una foto (JPG, PNG, WebP, GIF) ni un video (MP4, MOV, WebM) válido.",
        )
    extension, content_type = found
    keep = Path(original).suffix.lower() in SAME_EXTENSION.get(extension, {extension})
    name = original if keep else f"{Path(original).stem}{extension}"
    return SafeFile(data, name, extension, content_type)
