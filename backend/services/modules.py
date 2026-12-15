"""Módulos del rubro: el que está apagado no responde su API."""
import re

from fastapi import Request
from fastapi.responses import JSONResponse

from backend.database import SessionLocal
from backend.services import rubros, terms

# Las fotos de la web (/api/photos y paquetes) no dependen de ningún módulo.
_ROUTES = (
    ("galerias", re.compile(r"/api/(galleries|admin/(galleries|drive|drive-config))(/|$)")),
    ("blog", re.compile(r"/api/(blog|admin/blog-posts)(/|$)")),
    ("agenda", re.compile(r"/(api/(availability|admin/(appointments|calendar))|calendar\.ics)(/|$)")),
    ("portal", re.compile(r"/api/(client-portal|admin/clients/\d+/portal-account)(/|$)")),
    ("pedidos", re.compile(r"/api/(admin/orders|quotes)(/|$)")),
    ("tablero", re.compile(r"/api/(board|admin/board)(/|$)")),
)


def enabled(db=None) -> dict[str, bool]:
    """Sin paquete de rubro no se apaga nada."""
    rubro = terms.current(db)
    return {name: rubro.modules[name] if rubro else True for name in rubros.MODULES}


async def block_disabled(request: Request, call_next):
    module = next((name for name, path in _ROUTES if path.match(request.url.path)), None)
    if module:
        with SessionLocal() as db:
            on = enabled(db)[module]
        if not on:
            return JSONResponse({"detail": "Este módulo está apagado."}, status_code=404)
    return await call_next(request)
