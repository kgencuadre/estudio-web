"""Estado de cada conexión del estudio, para verlo todo en Ajustes."""

from datetime import datetime

from sqlalchemy.orm import Session

from backend import updater
from backend.config import settings
from backend.models import AdminPasskey
from backend.services.agent import get_or_create_ai_config
from backend.services.drive import get_or_create_drive_config
from backend.services.mailer import get_or_create_email_config

ENV_HELP = "Se configura en el archivo .env del equipo"


def _item(key: str, label: str, ready: bool, ok: str, pending: str, error: str = "") -> dict:
    state = "error" if error else "connected" if ready else "missing"
    return {"id": key, "label": label, "state": state, "detail": error or (ok if ready else pending)}


def _ai(db: Session) -> dict:
    cfg = get_or_create_ai_config(db)
    keys = (cfg.gemini_api_key, settings.GEMINI_API_KEY, cfg.deepseek_api_key, cfg.claude_api_key,
            cfg.openai_api_key, cfg.openrouter_api_key)
    ready = any((key or "").strip() for key in keys)
    return _item("ai", "Inteligencia artificial", ready, "Hay una clave guardada", "Sin clave de ningún proveedor",
                 cfg.last_error if ready else "")


def _backup() -> dict:
    copies = sorted((updater.ROOT / "respaldos").glob("studio_*.db"))
    last = datetime.fromtimestamp(copies[-1].stat().st_mtime).strftime("%Y-%m-%d %H:%M") if copies else ""
    return _item("backup", "Respaldo", bool(copies), f"Última copia: {last}", "Todavía no hay ninguna copia")


def _update() -> dict:
    installed = (updater.ROOT / ".git").exists()
    return _item("update", "Actualizaciones", installed, "Instalado desde GitHub",
                 "Esta carpeta no se instaló desde GitHub")


def list_connections(db: Session) -> list[dict]:
    email = get_or_create_email_config(db)
    drive = get_or_create_drive_config(db)
    has_email = bool(email.gmail_refresh_token or (email.sender_email.strip() and email.app_password.strip()))
    return [
        _item("password", "Contraseña", True, "El panel pide contraseña", ""),
        _item("passkey", "Huella o Face ID", db.query(AdminPasskey).count() > 0, "Registrada en un dispositivo",
              "Sin registrar"),
        _item("email", "Correo", has_email, email.gmail_connected_email or email.sender_email,
              "Sin cuenta de envío", email.last_error if has_email else ""),
        _item("drive", "Google Drive", bool(drive.refresh_token), drive.connected_email or "Cuenta vinculada",
              "Sin vincular", drive.last_error),
        _ai(db),
        _item("whatsapp", "WhatsApp",
              bool(settings.WHATSAPP_ACCESS_TOKEN.strip() and settings.WHATSAPP_PHONE_NUMBER_ID.strip()),
              "Credenciales guardadas", ENV_HELP),
        _item("instagram", "Instagram",
              bool(settings.INSTAGRAM_ACCESS_TOKEN.strip() and settings.INSTAGRAM_APP_SECRET.strip()),
              "Credenciales guardadas", ENV_HELP),
        _backup(),
        _update(),
    ]
