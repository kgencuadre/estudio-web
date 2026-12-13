import base64
from email.message import EmailMessage
from email.utils import formataddr
from urllib.parse import urlencode

import httpx
from sqlalchemy.orm import Session

from backend.models import DriveConfig, EmailConfig

GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
GMAIL_AUTH_SCOPES = f"openid email {GMAIL_SEND_SCOPE}"


def build_gmail_auth_url(cfg: DriveConfig, redirect_uri: str, state: str, login_hint: str = "") -> str:
    params = {
        "client_id": cfg.client_id.strip(),
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": GMAIL_AUTH_SCOPES,
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state,
    }
    if login_hint:
        params["login_hint"] = login_hint
    return f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"


def exchange_gmail_code(
    db: Session,
    email_cfg: EmailConfig,
    oauth_cfg: DriveConfig,
    code: str,
    redirect_uri: str,
) -> str:
    response = httpx.post(
        "https://oauth2.googleapis.com/token",
        data={
            "code": code,
            "client_id": oauth_cfg.client_id.strip(),
            "client_secret": oauth_cfg.client_secret.strip(),
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        },
        timeout=20,
    )
    if not response.is_success:
        raise RuntimeError(f"Google OAuth no pudo entregar permiso Gmail ({response.status_code})")

    tokens = response.json()
    access_token = tokens.get("access_token", "")
    if not access_token or not tokens.get("refresh_token"):
        raise RuntimeError("Google no entregó autorización persistente para Gmail. Vuelve a conectar y acepta el permiso de envío.")

    profile = httpx.get(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=15,
    )
    if not profile.is_success:
        raise RuntimeError("No se pudo verificar la cuenta Gmail autorizada")

    connected_email = profile.json().get("email", "").strip()
    sender_email = email_cfg.sender_email.strip()
    if not connected_email or connected_email.casefold() != sender_email.casefold():
        raise RuntimeError(
            f"Autorizaste {connected_email or 'una cuenta desconocida'}, pero el correo remitente configurado es {sender_email}."
        )

    email_cfg.gmail_access_token = access_token
    email_cfg.gmail_refresh_token = tokens["refresh_token"]
    email_cfg.gmail_connected_email = connected_email
    email_cfg.gmail_oauth_state = ""
    email_cfg.last_error = ""
    db.commit()
    return connected_email


def _fresh_access_token(db: Session, email_cfg: EmailConfig, oauth_cfg: DriveConfig) -> str:
    if not email_cfg.gmail_refresh_token:
        raise RuntimeError("Conecta la cuenta Gmail con el botón de autorización antes de enviar.")
    if not oauth_cfg.client_id or not oauth_cfg.client_secret:
        raise RuntimeError("Falta la configuración del cliente OAuth de Google.")

    response = httpx.post(
        "https://oauth2.googleapis.com/token",
        data={
            "client_id": oauth_cfg.client_id.strip(),
            "client_secret": oauth_cfg.client_secret.strip(),
            "refresh_token": email_cfg.gmail_refresh_token.strip(),
            "grant_type": "refresh_token",
        },
        timeout=20,
    )
    if not response.is_success:
        raise RuntimeError(f"No se pudo renovar el permiso Gmail ({response.status_code}). Vuelve a conectar la cuenta.")
    email_cfg.gmail_access_token = response.json().get("access_token", "")
    db.commit()
    return email_cfg.gmail_access_token


def send_gmail_api(
    db: Session,
    email_cfg: EmailConfig,
    oauth_cfg: DriveConfig,
    *,
    to_email: str,
    to_name: str,
    subject: str,
    body: str,
) -> None:
    if email_cfg.gmail_connected_email.casefold() != email_cfg.sender_email.strip().casefold():
        raise RuntimeError("La cuenta autorizada no coincide con el correo remitente configurado. Vuelve a conectar Gmail.")

    msg = EmailMessage()
    msg["From"] = formataddr((email_cfg.sender_name.strip(), email_cfg.sender_email.strip()))
    msg["To"] = formataddr((to_name.strip(), to_email.strip())) if to_name.strip() else to_email.strip()
    msg["Subject"] = subject.strip()
    msg.set_content(body.strip())
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii").rstrip("=")

    token = _fresh_access_token(db, email_cfg, oauth_cfg)
    response = httpx.post(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        headers={"Authorization": f"Bearer {token}"},
        json={"raw": raw},
        timeout=30,
    )
    if response.status_code == 401:
        token = _fresh_access_token(db, email_cfg, oauth_cfg)
        response = httpx.post(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
            headers={"Authorization": f"Bearer {token}"},
            json={"raw": raw},
            timeout=30,
        )
    if not response.is_success:
        detail = response.json().get("error", {}).get("message", "Error desconocido")
        raise RuntimeError(f"Gmail API rechazó el envío ({response.status_code}): {detail[:180]}")
