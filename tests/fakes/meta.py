"""Simulador local de la Graph API y webhooks de Meta (WhatsApp e Instagram)."""
from __future__ import annotations

import hashlib
import hmac
import json
import uuid
from typing import Any

import httpx


def sign_meta_payload(raw_body: bytes, secret: str) -> str:
    """Genera la cabecera X-Hub-Signature-256 oficial de Meta."""
    digest = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


def build_whatsapp_webhook(
    from_phone: str = "56911111111",
    name: str = "Cliente Prueba",
    messages: list[dict[str, Any]] | None = None,
    statuses: list[dict[str, Any]] | None = None,
    field: str = "messages",
    extra_value: dict[str, Any] | None = None,
    phone_number_id: str = "123456789",
) -> dict[str, Any]:
    """Construye un payload de webhook de WhatsApp Cloud API según documentación de Meta."""
    value: dict[str, Any] = {
        "messaging_product": "whatsapp",
        "metadata": {
            "display_phone_number": "56900000000",
            "phone_number_id": phone_number_id,
        },
    }
    if messages is not None:
        value["contacts"] = [{"profile": {"name": name}, "wa_id": from_phone}]
        normalized = []
        for idx, msg in enumerate(messages):
            item = {"from": from_phone, "timestamp": "1734200000", **msg}
            item.setdefault("id", f"wamid.in_{idx}_{uuid.uuid4().hex[:8]}")
            normalized.append(item)
        value["messages"] = normalized
    if statuses is not None:
        value["statuses"] = statuses
    if extra_value:
        value.update(extra_value)

    return {
        "object": "whatsapp_business_account",
        "entry": [{"id": "waba_1", "changes": [{"field": field, "value": value}]}],
    }


def build_whatsapp_echo_webhook(
    to_phone: str,
    text: str,
    msg_id: str | None = None,
    msg_type: str = "text",
    phone_number_id: str = "123456789",
) -> dict[str, Any]:
    """Construye un evento smb_message_echoes (mensaje enviado desde el celular en coexistencia)."""
    echo: dict[str, Any] = {
        "from": "56900000000",
        "to": to_phone,
        "id": msg_id or f"wamid.echo_{uuid.uuid4().hex[:8]}",
        "timestamp": "1734200100",
        "type": msg_type,
    }
    if msg_type == "text":
        echo["text"] = {"body": text}
    return build_whatsapp_webhook(
        from_phone=to_phone,
        field="smb_message_echoes",
        extra_value={"message_echoes": [echo]},
        phone_number_id=phone_number_id,
    )


def build_whatsapp_history_webhook(
    threads: list[dict[str, Any]],
    phone_number_id: str = "123456789",
) -> dict[str, Any]:
    """Construye un evento history de coexistencia con hilos previos."""
    return build_whatsapp_webhook(
        field="history",
        extra_value={"history": [{"threads": threads}]},
        phone_number_id=phone_number_id,
    )


def build_whatsapp_state_sync_webhook(
    contacts: list[dict[str, Any]],
    phone_number_id: str = "123456789",
) -> dict[str, Any]:
    """Construye un evento smb_app_state_sync con contactos sincronizados desde el celular."""
    return build_whatsapp_webhook(
        field="smb_app_state_sync",
        extra_value={"state_sync": [{"type": "contact", "contacts": contacts}]},
        phone_number_id=phone_number_id,
    )


def build_instagram_webhook(
    sender_id: str,
    events: list[dict[str, Any]],
    recipient_id: str = "ig_biz_1",
) -> dict[str, Any]:
    """Construye un payload de webhook de Instagram Messaging según documentación de Meta."""
    messaging = []
    for ev in events:
        if "message" in ev or "reaction" in ev or "read" in ev or "delivery" in ev or "postback" in ev:
            messaging.append({"sender": {"id": sender_id}, "recipient": {"id": recipient_id}, **ev})
        else:
            messaging.append(
                {
                    "sender": {"id": sender_id},
                    "recipient": {"id": recipient_id},
                    "timestamp": 1734200000000,
                    "message": ev,
                }
            )
    return {
        "object": "instagram",
        "entry": [{"id": recipient_id, "time": 1734200000000, "messaging": messaging}],
    }


class FakeMetaServer:
    """Servidor falso de Meta Graph API que opera 100% en memoria sin internet."""

    def __init__(self, app_secret: str = "secreto-sim-meta"):
        self.app_secret = app_secret
        self.sent_messages: list[dict[str, Any]] = []
        self.read_receipts: list[dict[str, Any]] = []
        self.templates: list[dict[str, Any]] = [
            {
                "id": "tpl_1",
                "name": "recordatorio_cita",
                "status": "APPROVED",
                "category": "UTILITY",
                "language": "es",
                "components": [{"type": "BODY", "text": "Hola {{1}}, te recordamos tu cita el {{2}}."}],
            }
        ]
        self.media_blobs: dict[str, tuple[bytes, str]] = {}
        self._queued_errors: list[dict[str, Any]] = []
        self._counter = 0

    def queue_error(self, status_code: int = 400, code: int = 131047, message: str = "Re-engagement message", title: str = "Error") -> None:
        """Programa un fallo en la siguiente llamada saliente a Meta."""
        self._queued_errors.append(
            {
                "status_code": status_code,
                "body": {
                    "error": {
                        "message": message,
                        "type": "OAuthException",
                        "code": code,
                        "error_data": {"details": message},
                        "title": title,
                    }
                },
            }
        )

    def register_media(self, media_id: str, data: bytes, mime_type: str = "image/jpeg") -> None:
        """Registra un archivo multimedia descargable por su ID."""
        self.media_blobs[media_id] = (data, mime_type)

    def send_webhook(self, client: Any, url: str, payload: dict[str, Any], secret: str | None = None):
        """Envía un webhook firmado con X-Hub-Signature-256 al servidor FastAPI."""
        raw = json.dumps(payload).encode("utf-8")
        sig = sign_meta_payload(raw, secret or self.app_secret)
        return client.post(url, content=raw, headers={"X-Hub-Signature-256": sig, "Content-Type": "application/json"})

    def _next_id(self, prefix: str = "wamid.out") -> str:
        self._counter += 1
        return f"{prefix}_{self._counter}"

    def _handle_request(self, request: httpx.Request) -> httpx.Response:
        host = request.url.host
        if host not in ("graph.facebook.com", "lookaside.fbsbx.com"):
            return httpx.Response(404, json={"error": {"message": f"Host no simulado: {host}"}})

        if self._queued_errors and request.method == "POST":
            err = self._queued_errors.pop(0)
            return httpx.Response(err["status_code"], json=err["body"])

        path = request.url.path
        if request.method == "POST" and path.endswith("/messages"):
            body = json.loads(request.content.decode("utf-8") or "{}")
            if body.get("status") == "read":
                self.read_receipts.append(body)
                return httpx.Response(200, json={"success": True})
            msg_id = self._next_id("mid.out" if "recipient" in body else "wamid.out")
            self.sent_messages.append({"path": path, "message_id": msg_id, **body})
            if "recipient" in body:
                return httpx.Response(200, json={"recipient_id": body["recipient"].get("id", ""), "message_id": msg_id})
            return httpx.Response(
                200,
                json={
                    "messaging_product": "whatsapp",
                    "contacts": [{"input": body.get("to", ""), "wa_id": body.get("to", "")}],
                    "messages": [{"id": msg_id}],
                },
            )

        if path.endswith("/message_templates"):
            if request.method == "GET":
                return httpx.Response(200, json={"data": self.templates})
            if request.method == "POST":
                body = json.loads(request.content.decode("utf-8") or "{}")
                tpl = {
                    "id": self._next_id("tpl"),
                    "name": body.get("name", ""),
                    "status": "PENDING",
                    "category": body.get("category", "UTILITY"),
                    "language": body.get("language", "es"),
                    "components": body.get("components", []),
                }
                self.templates.append(tpl)
                return httpx.Response(200, json={"id": tpl["id"], "status": tpl["status"], "category": tpl["category"]})

        media_id = path.strip("/").split("/")[-1]
        if request.method == "GET" and media_id in self.media_blobs:
            data, mime = self.media_blobs[media_id]
            if "download" in str(request.url) or host == "lookaside.fbsbx.com":
                return httpx.Response(200, content=data, headers={"Content-Type": mime})
            return httpx.Response(
                200,
                json={
                    "url": f"https://lookaside.fbsbx.com/whatsapp_business/attachments/{media_id}?download=1",
                    "mime_type": mime,
                    "id": media_id,
                },
            )

        return httpx.Response(404, json={"error": {"message": f"Ruta no simulada: {request.method} {path}"}})

    def install(self, monkeypatch: Any) -> "FakeMetaServer":
        """Intercepta httpx.AsyncClient y httpx.Client para redirigir llamadas a Meta hacia este simulador."""
        transport = httpx.MockTransport(self._handle_request)
        orig_async = httpx.AsyncClient
        orig_sync = httpx.Client

        def fake_async_client(*args: Any, **kwargs: Any) -> httpx.AsyncClient:
            kwargs.setdefault("transport", transport)
            return orig_async(*args, **kwargs)

        def fake_sync_client(*args: Any, **kwargs: Any) -> httpx.Client:
            kwargs.setdefault("transport", transport)
            return orig_sync(*args, **kwargs)

        monkeypatch.setattr(httpx, "AsyncClient", fake_async_client)
        monkeypatch.setattr(httpx, "Client", fake_sync_client)
        return self
