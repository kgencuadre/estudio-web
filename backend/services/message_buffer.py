"""
Debounce / buffer de 5 segundos para agrupar mensajes consecutivos del mismo chat
antes de llamar al agente IA (ahorra tokens y evita respuestas fragmentadas).
"""
import asyncio
from dataclasses import dataclass, field
from typing import Awaitable, Callable

from backend.database import SessionLocal
from backend.models import Message
from backend.services.agent import process_chat_message

DEBOUNCE_SECONDS = 5.0


@dataclass
class _PendingBatch:
    channel: str
    session_key: str
    texts: list[str] = field(default_factory=list)
    phone: str = ""
    client_name: str = ""
    external_ids: set[str] = field(default_factory=set)
    generation: int = 0
    timer_task: asyncio.Task | None = None
    future: asyncio.Future | None = None


_batches: dict[str, _PendingBatch] = {}
_lock = asyncio.Lock()


def _already_processed(external_id: str) -> bool:
    if not external_id:
        return False
    db = SessionLocal()
    try:
        return db.query(Message.id).filter(Message.external_id == external_id).first() is not None
    finally:
        db.close()


async def buffer_and_process_web(
    *,
    session_key: str,
    user_message: str,
    phone: str = "",
    client_name: str = "",
    delay_seconds: float = DEBOUNCE_SECONDS,
) -> tuple[str, bool]:
    """Agrupa mensajes web por `session_key` durante `delay_seconds` y retorna (reply, using_fallback)."""
    loop = asyncio.get_running_loop()
    my_future: asyncio.Future[tuple[str, bool]] = loop.create_future()

    async with _lock:
        batch = _batches.get(session_key)
        if batch is None:
            batch = _PendingBatch(channel="web", session_key=session_key)
            _batches[session_key] = batch
        else:
            if batch.timer_task and not batch.timer_task.done():
                batch.timer_task.cancel()
            if batch.future and not batch.future.done():
                # El caller anterior fue reemplazado por este mensaje más reciente
                batch.future.set_result(("", False))

        batch.texts.append(user_message)
        if phone:
            batch.phone = phone
        if client_name:
            batch.client_name = client_name
        batch.generation += 1
        gen = batch.generation
        batch.future = my_future

        async def _flush_after_delay() -> None:
            try:
                await asyncio.sleep(delay_seconds)
            except asyncio.CancelledError:
                return

            async with _lock:
                cur = _batches.get(session_key)
                if cur is None or cur.generation != gen:
                    return
                _batches.pop(session_key, None)

            combined = "\n".join(t for t in cur.texts if t).strip()
            target_future = cur.future

            def _run_sync() -> tuple[str, bool]:
                db = SessionLocal()
                try:
                    return process_chat_message(
                        db,
                        channel="web",
                        session_key=session_key,
                        user_message=combined,
                        phone=cur.phone,
                        client_name=cur.client_name,
                    )
                finally:
                    db.close()

            try:
                result = await asyncio.to_thread(_run_sync)
                if target_future and not target_future.done():
                    target_future.set_result(result)
            except Exception as exc:
                if target_future and not target_future.done():
                    target_future.set_exception(exc)

        batch.timer_task = asyncio.create_task(_flush_after_delay())

    return await my_future


async def buffer_and_dispatch_webhook(
    *,
    channel: str,
    session_key: str,
    user_message: str,
    phone: str = "",
    client_name: str = "",
    external_id: str = "",
    send_reply: Callable[[str], Awaitable[None]],
    delay_seconds: float = DEBOUNCE_SECONDS,
) -> bool:
    """Agrupa mensajes de webhook (WhatsApp/Instagram) en background durante `delay_seconds`."""
    if external_id and await asyncio.to_thread(_already_processed, external_id):
        return False

    async with _lock:
        batch = _batches.get(session_key)
        if batch is not None and external_id and external_id in batch.external_ids:
            return False

        if batch is None:
            batch = _PendingBatch(channel=channel, session_key=session_key)
            _batches[session_key] = batch
        elif batch.timer_task and not batch.timer_task.done():
            batch.timer_task.cancel()

        batch.texts.append(user_message)
        if phone:
            batch.phone = phone
        if client_name:
            batch.client_name = client_name
        if external_id:
            batch.external_ids.add(external_id)
        batch.generation += 1
        gen = batch.generation
        first_ext_id = next(iter(batch.external_ids), "")

        async def _flush_and_send() -> None:
            try:
                await asyncio.sleep(delay_seconds)
            except asyncio.CancelledError:
                return

            async with _lock:
                cur = _batches.get(session_key)
                if cur is None or cur.generation != gen:
                    return
                _batches.pop(session_key, None)

            combined = "\n".join(t for t in cur.texts if t).strip()

            def _run_sync() -> tuple[str, bool]:
                db = SessionLocal()
                try:
                    return process_chat_message(
                        db,
                        channel=channel,
                        session_key=session_key,
                        user_message=combined,
                        phone=cur.phone,
                        client_name=cur.client_name,
                        external_id=first_ext_id,
                    )
                finally:
                    db.close()

            reply, _ = await asyncio.to_thread(_run_sync)
            if reply:
                await send_reply(reply)

        batch.timer_task = asyncio.create_task(_flush_and_send())
    return True
