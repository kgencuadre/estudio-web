from io import BytesIO
from pathlib import Path
import uuid

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from backend.config import settings

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_BYTES = 1_500_000
MAX_IMAGE_SIDE = 1600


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

    folder = Path(settings.UPLOAD_DIR) / "chat"
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.webp"
    (folder / filename).write_bytes(output.getvalue())
    return f"/uploads/chat/{filename}"
