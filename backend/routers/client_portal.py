import hashlib
import hmac
import secrets
import time
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session
from backend.config import settings
from backend.database import get_db
from backend.models import Client, ClientPortalAccount, Gallery
from backend.schemas import GalleryOut
from backend.routers.public import _photo_to_out
from backend.services.rate_limit import check_rate_limit

router = APIRouter(prefix="/api/client-portal", tags=["client-portal"])

class LoginIn(BaseModel):
    email: str
    password: str

def _hash(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 310_000).hex()
    return f"{salt}${digest}"

def _token(account_id: int, expires: int) -> str:
    data = f"client:{account_id}:{expires}"
    sig = hmac.new(settings.ADMIN_SECRET.encode(), data.encode(), hashlib.sha256).hexdigest()
    return f"{account_id}:{expires}:{sig}"

def _account(authorization: str | None, db: Session) -> ClientPortalAccount:
    try:
        aid, exp, sig = authorization.removeprefix("Bearer ").split(":")
        aid, exp = int(aid), int(exp)
    except Exception:
        raise HTTPException(status_code=401, detail="Inicia sesión para continuar")
    if exp < int(time.time()) or not hmac.compare_digest(sig, _token(aid, exp).rsplit(":",1)[1]):
        raise HTTPException(status_code=401, detail="La sesión venció")
    account = db.query(ClientPortalAccount).filter_by(id=aid).first()
    if not account: raise HTTPException(status_code=401, detail="Cuenta no disponible")
    return account

@router.post("/login")
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "client_login", max_requests=5, window_seconds=300)
    account = db.query(ClientPortalAccount).filter(ClientPortalAccount.email == payload.email.strip().lower()).first()
    if not account: raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    salt, digest = account.password_hash.split("$",1)
    if not hmac.compare_digest(_hash(payload.password, salt).split("$",1)[1], digest):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    return {"token": _token(account.id, int(time.time()) + 60*60*24*14), "name": account.client.name}

@router.get("/galleries")
def client_galleries(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    account = _account(authorization, db)
    galleries = db.query(Gallery).filter(Gallery.client_id == account.client_id).order_by(Gallery.id.desc()).all()
    return [GalleryOut(id=g.id, client_id=g.client_id, slug=g.slug, title=g.title, event_date=g.event_date,
        allow_download=g.allow_download, is_public=g.is_public, has_pin=False, locked=False,
        expires_at=g.expires_at, created_at=g.created_at, client_name=g.client.name if g.client else None,
        photos=[_photo_to_out(p) for p in g.photos]) for g in galleries]
