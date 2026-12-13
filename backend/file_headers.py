"""Cabeceras para que ningún archivo subido se ejecute como página."""
from fastapi import Request

UPLOADED_PATHS = ("/uploads/", "/api/photos/")
SHOWN_INLINE = ("image/", "video/")


async def add_file_safety_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    if response.status_code != 200 or not request.url.path.startswith(UPLOADED_PATHS):
        return response
    content_type = response.headers.get("content-type", "")
    if not content_type.startswith(SHOWN_INLINE) or content_type.startswith("image/svg"):
        response.headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
        response.headers.setdefault("Content-Disposition", "attachment")
    return response
