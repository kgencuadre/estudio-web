"""Si la respuesta automática no sale, el chat lo dice en vez de darla por enviada."""
import asyncio

from backend.database import SessionLocal
from backend.models import Conversation, Message
from backend.services import message_buffer
from backend.services.inbox import add_message


def test_una_respuesta_que_no_sale_queda_fallida_y_pide_ayuda(client, monkeypatch):
    def fake_process(db, *, session_key, **_):
        conv = Conversation(channel="whatsapp", session_key=session_key, phone="50600000000")
        db.add(conv)
        db.flush()
        add_message(db, conv.id, role="assistant", content="hola")
        db.commit()
        return "hola", False

    monkeypatch.setattr(message_buffer, "process_chat_message", fake_process)

    async def refuse(_):
        return {"sent": False, "reason": "rechazado"}

    async def run():
        await message_buffer.buffer_and_dispatch_webhook(
            channel="whatsapp", session_key="wa:no-sale", user_message="hola", send_reply=refuse, delay_seconds=0,
        )
        await message_buffer._batches["wa:no-sale"].timer_task

    asyncio.run(run())
    db = SessionLocal()
    try:
        conv = db.query(Conversation).filter(Conversation.session_key == "wa:no-sale").one()
        assert conv.needs_help is True
        assert db.query(Message).filter(Message.conversation_id == conv.id).one().status == "fallido"
    finally:
        db.close()
