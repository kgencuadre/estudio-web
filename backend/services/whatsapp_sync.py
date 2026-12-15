"""Sincronización de coexistencia: mensajes escritos desde el celular, historial y contactos."""
from typing import Any

from sqlalchemy.orm import Session

from backend.models import Client, Conversation, Message, utcnow
from backend.services import handoff
from backend.services.inbox import add_message, already_sent
from backend.services.meta import parse_whatsapp_message


def _get_or_create_wa_conversation(db: Session, phone: str, client_name: str = "") -> Conversation:
    session_key = f"wa:{phone}"
    conv = db.query(Conversation).filter(Conversation.session_key == session_key).first()
    if conv is None:
        client = db.query(Client).filter(Client.phone == phone).first()
        if client is None and client_name:
            client = Client(name=client_name, phone=phone)
            db.add(client)
            db.flush()
        conv = Conversation(
            channel="whatsapp",
            session_key=session_key,
            phone=phone,
            client_id=client.id if client else None,
        )
        db.add(conv)
        db.flush()
    return conv


def process_phone_echoes(db: Session, echoes: list[dict[str, Any]]) -> int:
    """Registra mensajes enviados desde el celular del dueño y pausa la IA."""
    processed = 0
    for echo in echoes:
        to_phone = (echo.get("to") or "").strip()
        ext_id = (echo.get("id") or "").strip()
        if not to_phone or (ext_id and already_sent(db, ext_id)):
            continue
        parsed = parse_whatsapp_message(echo)
        if not parsed:
            continue
        text_body, kind, extra = parsed
        conv = _get_or_create_wa_conversation(db, to_phone)
        add_message(
            db,
            conv.id,
            role="assistant",
            content=text_body,
            external_id=ext_id,
            author="Celular",
            kind=kind,
            status="enviado",
            sender="celular",
            meta=extra,
        )
        conv.last_message_at = utcnow()
        handoff.person_wrote(db, conv)
        db.commit()
        processed += 1
    return processed


def process_history_sync(db: Session, history_batches: list[dict[str, Any]]) -> int:
    """Importa hilos históricos entregados por Meta sin disparar respuestas de IA."""
    processed = 0
    for batch in history_batches:
        for thread in batch.get("threads") or []:
            peer_phone = (thread.get("id") or "").strip()
            if not peer_phone:
                continue
            conv = _get_or_create_wa_conversation(db, peer_phone)
            for msg in thread.get("messages") or []:
                ext_id = (msg.get("id") or "").strip()
                if ext_id and already_sent(db, ext_id):
                    continue
                parsed = parse_whatsapp_message(msg)
                if not parsed:
                    continue
                text_body, kind, extra = parsed
                is_from_customer = (msg.get("from") or "").strip() == peer_phone
                add_message(
                    db,
                    conv.id,
                    role="user" if is_from_customer else "assistant",
                    content=text_body,
                    external_id=ext_id,
                    author="" if is_from_customer else "Celular",
                    kind=kind,
                    status="entregado",
                    sender="cliente" if is_from_customer else "celular",
                    meta=extra,
                )
                processed += 1
            db.commit()
    return processed


def process_state_sync(db: Session, state_items: list[dict[str, Any]]) -> int:
    """Importa o actualiza contactos sincronizados desde WhatsApp Business App."""
    processed = 0
    for item in state_items:
        for c in item.get("contacts") or []:
            phone = (c.get("phone_number") or c.get("wa_id") or "").strip()
            name = (c.get("full_name") or c.get("first_name") or "").strip()
            if not phone or not name:
                continue
            client = db.query(Client).filter(Client.phone == phone).first()
            if client is None:
                client = Client(name=name, phone=phone)
                db.add(client)
            elif not client.name:
                client.name = name
            db.flush()
            conv = db.query(Conversation).filter(Conversation.session_key == f"wa:{phone}").first()
            if conv and not conv.client_id:
                conv.client_id = client.id
            db.commit()
            processed += 1
    return processed
