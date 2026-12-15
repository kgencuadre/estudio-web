"""Tailscale Funnel: publica la web en una dirección HTTPS fija de internet.

Se usa `tailscale funnel --bg`, así Tailscale guarda la configuración y la mantiene
activa aunque la web o el equipo se reinicien, hasta que se apague desde el panel."""
import json
import re
import shutil
import subprocess
from pathlib import Path

COMMAND_TIMEOUT_S = 25
STATUS_TIMEOUT_S = 8
MAC_APP_BINARY = Path("/Applications/Tailscale.app/Contents/MacOS/Tailscale")
AUTH_URL = re.compile(r"https://login\.tailscale\.com/\S+")


class FunnelError(Exception):
    """Mensaje pensado para mostrarse al dueño tal cual."""


def find_binary() -> str | None:
    return shutil.which("tailscale") or (str(MAC_APP_BINARY) if MAC_APP_BINARY.exists() else None)


def _run(binary: str, args: list[str], timeout: int) -> subprocess.CompletedProcess:
    try:
        return subprocess.run([binary, *args], capture_output=True, text=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as exc:
        output = f"{exc.stdout or ''}{exc.stderr or ''}"
        if isinstance(output, bytes):
            output = output.decode(errors="replace")
        url = AUTH_URL.search(output)
        if url:
            raise FunnelError(f"Tailscale necesita que lo autorices una vez: abre {url.group(0)} y vuelve a pulsar Activar.") from exc
        raise FunnelError("Tailscale no respondió a tiempo. Revisa que esté abierto y con la sesión iniciada.") from exc
    except OSError as exc:
        raise FunnelError("No se pudo ejecutar Tailscale.") from exc


def public_url(binary: str) -> str | None:
    """Dirección pública si el Funnel está encendido; None si no."""
    result = _run(binary, ["funnel", "status", "--json"], STATUS_TIMEOUT_S)
    if result.returncode != 0:
        return None
    try:
        data = json.loads(result.stdout or "{}")
    except json.JSONDecodeError:
        return None
    allowed = data.get("AllowFunnel") or {}
    for host, enabled in allowed.items():
        if enabled:
            return f"https://{host.removesuffix(':443')}"
    return None


def status() -> dict:
    binary = find_binary()
    if binary is None:
        return {"installed": False, "running": False, "active": False, "url": None}
    result = _run(binary, ["status", "--json"], STATUS_TIMEOUT_S)
    try:
        running = json.loads(result.stdout or "{}").get("BackendState") == "Running"
    except json.JSONDecodeError:
        running = False
    url = public_url(binary) if running else None
    return {"installed": True, "running": running, "active": url is not None, "url": url}


def _require_ready() -> str:
    current = status()
    if not current["installed"]:
        raise FunnelError("Tailscale no está instalado en este equipo.")
    if not current["running"]:
        raise FunnelError("Tailscale está cerrado o no has entrado con tu cuenta. Ábrelo e inicia con tu cuenta.")
    return find_binary() or ""


def enable(port: int) -> dict:
    binary = _require_ready()
    result = _run(binary, ["funnel", "--bg", str(port)], COMMAND_TIMEOUT_S)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout).strip().splitlines()
        raise FunnelError(detail[-1] if detail else "Tailscale no pudo activar el Funnel.")
    current = status()
    if not current["active"]:
        raise FunnelError("Tailscale no confirmó el Funnel. Activa «Funnel» para este equipo en la consola de Tailscale.")
    return current


def disable() -> dict:
    binary = _require_ready()
    result = _run(binary, ["funnel", "reset"], COMMAND_TIMEOUT_S)
    if result.returncode != 0:
        raise FunnelError("Tailscale no pudo apagar el Funnel.")
    return status()
