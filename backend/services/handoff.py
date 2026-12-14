"""Traspaso entre la IA y la persona: cuándo calla la IA y cuándo pide ayuda."""
from datetime import timedelta

from sqlalchemy.orm import Session

from backend.models import Conversation, utcnow
from backend.services import autoreply

HELP_MARK = "[AYUDA]"
HELP_GUIDE = (
    "\n- Si no sabes la respuesta o te falta un dato, no lo inventes: di que lo consultarás con el equipo "
    f"y termina el mensaje con {HELP_MARK} (no se muestra)."
)


def person_wrote(db: Session, conv: Conversation) -> None:
    """Contestó alguien del equipo: la IA espera y el pedido de ayuda queda atendido."""
    minutes = autoreply.config(db).pause_minutes
    conv.ai_resume_at = utcnow() + timedelta(minutes=minutes) if minutes else None
    conv.needs_help = False


def read_reply(text: str) -> tuple[str, bool]:
    """El texto sin la marca y si la traía."""
    return text.replace(HELP_MARK, "").strip(), HELP_MARK in text
