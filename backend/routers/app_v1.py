"""API v1 para la app móvil Mensajero. Contrato: tests/contract/app_v1."""
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.services import business
from backend.services.rate_limit import check_rate_limit

API_VERSION = 1
SERVER_VERSION = "1.0.0"
HELLO_PER_MINUTE = 60

router = APIRouter(prefix="/api/app/v1", tags=["app móvil"])


@router.get("/hello")
def hello(request: Request, db: Session = Depends(get_db)):
    """Saludo sin sesión: sirve para comprobar que la dirección es de este servidor."""
    check_rate_limit(request, "app_v1_hello", max_requests=HELLO_PER_MINUTE)
    return {
        "api": API_VERSION,
        "server_version": SERVER_VERSION,
        "studio_name": business.profile(db).name,
        "features": [],
    }
