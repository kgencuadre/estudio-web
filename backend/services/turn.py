"""Servidores ICE para las llamadas: STUN gratuito y TURN de Cloudflare si está configurado."""
from __future__ import annotations

import logging
import time

import httpx

from backend.config import settings

logger = logging.getLogger(__name__)

DEFAULT_ICE_SERVERS: list[dict] = [{"urls": "stun:stun.l.google.com:19302"}]
CLOUDFLARE_TURN_URL = "https://rtc.live.cloudflare.com/v1/turn/keys/{key_id}/credentials/generate-ice-servers"
CREDENTIAL_TTL_SECONDS = 3600
REFRESH_MARGIN_SECONDS = 600
REQUEST_TIMEOUT_SECONDS = 4.0

_cache: dict = {"servers": None, "expires_at": 0.0}


def turn_configured() -> bool:
    return bool(settings.CLOUDFLARE_TURN_KEY_ID.strip() and settings.CLOUDFLARE_TURN_API_TOKEN.strip())


def reset_cache() -> None:
    _cache["servers"] = None
    _cache["expires_at"] = 0.0


def _parse(data: object) -> list[dict] | None:
    servers = data.get("iceServers") if isinstance(data, dict) else None
    if isinstance(servers, dict):
        servers = [servers]
    if not isinstance(servers, list) or not servers:
        return None
    return [server for server in servers if isinstance(server, dict) and server.get("urls")] or None


async def get_ice_servers() -> list[dict]:
    """STUN siempre; con Cloudflare configurado añade TURN con credenciales que caducan."""
    if not turn_configured():
        return list(DEFAULT_ICE_SERVERS)
    now = time.time()
    if _cache["servers"] and now < _cache["expires_at"]:
        return list(_cache["servers"])
    url = CLOUDFLARE_TURN_URL.format(key_id=settings.CLOUDFLARE_TURN_KEY_ID.strip())
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
            response = await client.post(
                url,
                headers={"Authorization": f"Bearer {settings.CLOUDFLARE_TURN_API_TOKEN.strip()}"},
                json={"ttl": CREDENTIAL_TTL_SECONDS},
            )
        response.raise_for_status()
        servers = _parse(response.json())
    except (httpx.HTTPError, ValueError) as error:
        logger.warning("No se pudo pedir TURN a Cloudflare: %s", type(error).__name__)
        return list(DEFAULT_ICE_SERVERS)
    if servers is None:
        logger.warning("Cloudflare TURN devolvió una respuesta sin servidores.")
        return list(DEFAULT_ICE_SERVERS)
    _cache["servers"] = servers
    _cache["expires_at"] = now + CREDENTIAL_TTL_SECONDS - REFRESH_MARGIN_SECONDS
    return list(servers)
