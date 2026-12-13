import json
import time
import secrets
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url, options_to_json
from webauthn.helpers.structs import (
    AuthenticatorAttachment,
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    AuthenticatorTransport,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from backend.config import settings
from backend.database import get_db
from backend.models import AdminPasskey, AdminPasskeySetting, WebAuthnChallenge
from backend.services.auth import make_admin_token, verify_admin_token

router = APIRouter(prefix="/api/admin/passkeys", tags=["admin-passkeys"])
CHALLENGE_TTL_SECONDS = 300


class CredentialPayload(BaseModel):
    credential: dict


class PasskeySettingPayload(BaseModel):
    require_on_app_open: bool


def _origin_and_rp_id(request: Request) -> tuple[str, str]:
    origin = str(request.base_url).rstrip("/")
    parsed = urlsplit(origin)
    host = parsed.hostname
    if not host or (parsed.scheme != "https" and host not in {"localhost", "127.0.0.1"}):
        raise HTTPException(status_code=400, detail="Las llaves de acceso requieren HTTPS.")
    return origin, host


def _save_challenge(db: Session, purpose: str, challenge: bytes) -> None:
    now = int(time.time())
    db.query(WebAuthnChallenge).filter(WebAuthnChallenge.expires_at < now).delete()
    db.add(WebAuthnChallenge(
        id=secrets.token_urlsafe(24),
        challenge=bytes_to_base64url(challenge),
        purpose=purpose,
        expires_at=now + CHALLENGE_TTL_SECONDS,
    ))
    db.commit()


def _consume_challenge(db: Session, purpose: str) -> bytes:
    now = int(time.time())
    item = db.query(WebAuthnChallenge).filter(
        WebAuthnChallenge.purpose == purpose,
        WebAuthnChallenge.expires_at >= now,
    ).order_by(WebAuthnChallenge.expires_at.desc()).first()
    if not item:
        raise HTTPException(status_code=400, detail="La solicitud expiró. Inténtalo de nuevo.")
    challenge = base64url_to_bytes(item.challenge)
    db.delete(item)
    db.commit()
    return challenge


def _setting(db: Session) -> AdminPasskeySetting:
    row = db.get(AdminPasskeySetting, 1)
    if row is None:
        row = AdminPasskeySetting(id=1, require_on_app_open=False)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/config")
def read_public_config(db: Session = Depends(get_db)):
    return {
        "require_on_app_open": bool(_setting(db).require_on_app_open),
        "registered": db.query(AdminPasskey).count() > 0,
    }


@router.get("")
def read_passkeys(_: str = Depends(verify_admin_token), db: Session = Depends(get_db)):
    return {
        "require_on_app_open": bool(_setting(db).require_on_app_open),
        "registered": db.query(AdminPasskey).count() > 0,
        "count": db.query(AdminPasskey).count(),
    }


@router.put("/config")
def update_config(
    payload: PasskeySettingPayload,
    _: str = Depends(verify_admin_token),
    db: Session = Depends(get_db),
):
    if payload.require_on_app_open and db.query(AdminPasskey).count() == 0:
        raise HTTPException(status_code=409, detail="Registra una llave de acceso antes de activar Face ID.")
    row = _setting(db)
    row.require_on_app_open = payload.require_on_app_open
    db.commit()
    return {"require_on_app_open": row.require_on_app_open, "registered": db.query(AdminPasskey).count() > 0}


@router.post("/registration/options")
def registration_options(
    request: Request,
    _: str = Depends(verify_admin_token),
    db: Session = Depends(get_db),
):
    origin, rp_id = _origin_and_rp_id(request)
    del origin
    existing = [
        PublicKeyCredentialDescriptor(id=base64url_to_bytes(item.credential_id))
        for item in db.query(AdminPasskey).all()
    ]
    options = generate_registration_options(
        rp_id=rp_id,
        rp_name=settings.STUDIO_NAME or "KG.Encuadre",
        user_id=b"kgencuadre-admin",
        user_name="administracion",
        user_display_name="Administración KG.Encuadre",
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=AuthenticatorAttachment.PLATFORM,
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=existing,
    )
    _save_challenge(db, "register", options.challenge)
    return json.loads(options_to_json(options))


@router.post("/registration/verify")
def registration_verify(
    payload: CredentialPayload,
    request: Request,
    _: str = Depends(verify_admin_token),
    db: Session = Depends(get_db),
):
    origin, rp_id = _origin_and_rp_id(request)
    challenge = _consume_challenge(db, "register")
    try:
        verification = verify_registration_response(
            credential=payload.credential,
            expected_challenge=challenge,
            expected_rp_id=rp_id,
            expected_origin=origin,
            require_user_verification=True,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail="No se pudo verificar la llave de acceso.") from exc

    credential_id = bytes_to_base64url(verification.credential_id)
    existing = db.query(AdminPasskey).filter(AdminPasskey.credential_id == credential_id).first()
    if existing:
        raise HTTPException(status_code=409, detail="Esta llave de acceso ya está registrada.")
    transports = payload.credential.get("response", {}).get("transports", [])
    db.add(AdminPasskey(
        credential_id=credential_id,
        public_key=bytes_to_base64url(verification.credential_public_key),
        sign_count=verification.sign_count,
        transports=json.dumps(transports),
    ))
    db.commit()
    return {"registered": True}


@router.post("/authentication/options")
def authentication_options(request: Request, db: Session = Depends(get_db)):
    _, rp_id = _origin_and_rp_id(request)
    keys = db.query(AdminPasskey).all()
    if not keys:
        raise HTTPException(status_code=404, detail="No hay una llave de acceso registrada.")
    options = generate_authentication_options(
        rp_id=rp_id,
        allow_credentials=[
            PublicKeyCredentialDescriptor(
                id=base64url_to_bytes(item.credential_id),
                transports=[AuthenticatorTransport(value) for value in json.loads(item.transports or "[]")],
            )
            for item in keys
        ],
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    _save_challenge(db, "authenticate", options.challenge)
    return json.loads(options_to_json(options))


@router.post("/authentication/verify")
def authentication_verify(
    payload: CredentialPayload,
    request: Request,
    db: Session = Depends(get_db),
):
    origin, rp_id = _origin_and_rp_id(request)
    credential_id = payload.credential.get("id", "")
    stored = db.query(AdminPasskey).filter(AdminPasskey.credential_id == credential_id).first()
    if stored is None:
        raise HTTPException(status_code=404, detail="La llave de acceso no está registrada.")
    challenge = _consume_challenge(db, "authenticate")
    try:
        verification = verify_authentication_response(
            credential=payload.credential,
            expected_challenge=challenge,
            expected_rp_id=rp_id,
            expected_origin=origin,
            credential_public_key=base64url_to_bytes(stored.public_key),
            credential_current_sign_count=stored.sign_count,
            require_user_verification=True,
        )
    except Exception as exc:
        raise HTTPException(status_code=401, detail="No se pudo verificar Face ID.") from exc

    stored.sign_count = verification.new_sign_count
    db.commit()
    return {"token": make_admin_token()}
