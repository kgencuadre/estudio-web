"""Traspaso entre la IA y la persona: cuándo calla la IA y cuándo pide ayuda."""
from datetime import timedelta

from sqlalchemy.orm import Session

from backend.models import Conversation, utcnow
from backend.services import autoreply, push_notifications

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


def ask_help(db: Session, conv: Conversation, message: str) -> None:
    """Marca que hace falta una persona y hace que se note aunque el chat esté archivado o silenciado."""
    # Sin silenciar, el aviso de mensaje nuevo ya salió.
    if conv.muted and not conv.needs_help:
        push_notifications.notify_safely(push_notifications.notify_incoming_chat, db, conv, message)
    conv.needs_help, conv.is_archived = True, False


def read_reply(text: str) -> tuple[str, bool]:
    """El texto sin la marca y si la traía."""
    return text.replace(HELP_MARK, "").strip(), HELP_MARK in text
