import os
import secrets
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
# Las pruebas apuntan a otro archivo para no leer nunca el .env real.
ENV_FILE = Path(os.environ.get("STUDIO_ENV_FILE") or BASE_DIR / ".env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    STUDIO_NAME: str = "Mi negocio"
    CURRENCY: str = "$"
    # Rubro de una instalación nueva (archivo de backend/rubros). Lo guardado en el panel manda.
    RUBRO: str = ""
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash"
    ADMIN_PASSWORD: str = ""
    ADMIN_SECRET: str = ""
    WHATSAPP_VERIFY_TOKEN: str = "mi_token_verificacion_whatsapp"
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    INSTAGRAM_VERIFY_TOKEN: str = ""
    INSTAGRAM_ACCESS_TOKEN: str = ""
    INSTAGRAM_ACCOUNT_ID: str = ""
    INSTAGRAM_APP_SECRET: str = ""
    META_GRAPH_API_VERSION: str = "v27.0"
    WHATSAPP_APP_SECRET: str = ""
    INSTAGRAM_APP_SECRET: str = ""
    DATABASE_URL: str = f"sqlite:///{BASE_DIR / 'studio.db'}"
    UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:admin@example.com"
    CALENDAR_ICS_TOKEN: str = ""
    CALENDAR_TIMEZONE: str = "America/Santiago"
    # Dirección pública de la web (https://…). Sin ella no se envían enlaces de recuperación.
    PUBLIC_URL: str = ""
    # TURN de Cloudflare (Realtime): ayuda a que las llamadas conecten tras NAT estrictos.
    CLOUDFLARE_TURN_KEY_ID: str = ""
    CLOUDFLARE_TURN_API_TOKEN: str = ""

    @field_validator("ADMIN_SECRET")
    @classmethod
    def _secreto_propio(cls, value: str) -> str:
        """Un valor público permitiría falsificar sesiones: se cambia por uno al azar."""
        if value.strip() in ("", "cambia-esta-clave-secreta-en-produccion"):
            return secrets.token_hex(32)
        return value

    @property
    def admin_password_is_safe(self) -> bool:
        return self.ADMIN_PASSWORD.strip() not in ("", "admin123")


settings = Settings()
Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
