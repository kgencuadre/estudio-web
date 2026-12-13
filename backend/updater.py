"""Actualiza el código desde GitHub. Solo biblioteca estándar: se usa desde la web y la terminal."""
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import threading
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IS_TERMUX = "com.termux" in os.environ.get("PREFIX", "")
GIT_TIMEOUT = 120
INSTALL_TIMEOUT = 3600
RESTART_DELAY = 1.5
_lock = threading.Lock()


class UpdateError(Exception):
    pass


def _env() -> dict:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
    if IS_TERMUX and "ANDROID_API_LEVEL" not in env:
        sdk = subprocess.run(["getprop", "ro.build.version.sdk"], capture_output=True, text=True).stdout.strip()
        env["ANDROID_API_LEVEL"] = sdk
    return env


def _run(args: list, timeout: int | None = GIT_TIMEOUT, show: bool = False) -> str:
    try:
        done = subprocess.run(args, cwd=ROOT, env=_env(), capture_output=not show, text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise UpdateError(f"No se pudo ejecutar {Path(args[0]).name}: {exc}") from exc
    if done.returncode != 0:
        detail = (done.stderr or done.stdout or "").strip().splitlines()[-3:]
        raise UpdateError(f"Falló {Path(args[0]).name}: " + " ".join(detail))
    return (done.stdout or "").strip()


def _git(*args: str) -> str:
    return _run(["git", *args])


def _fetch() -> str:
    """Descarga las novedades y devuelve la rama remota que se sigue."""
    if not (ROOT / ".git").exists():
        raise UpdateError("Esta carpeta no se instaló desde GitHub. Ejecuta: bash instalar.sh --adoptar")
    remote = "origin/" + _git("rev-parse", "--abbrev-ref", "HEAD")
    _git("fetch", "--quiet", "origin")
    return remote


def _version() -> str:
    return _git("log", "-1", "--format=%h · %cd", "--date=format:%Y-%m-%d %H:%M")


def status() -> dict:
    remote = _fetch()
    changes = _git("log", "--format=%s", f"HEAD..{remote}").splitlines()
    return {"version": _version(), "pendientes": len(changes), "cambios": changes[:20]}


def install_requirements(show: bool = False) -> None:
    """Con show=True (terminal) se ve el avance y no hay límite: en un móvil se compila mucho."""
    lines = (ROOT / "requirements.txt").read_text(encoding="utf-8").splitlines()
    if IS_TERMUX:  # sin binarios para Android: PostgreSQL fuera y uvicorn sin extras
        lines = [ln.replace("uvicorn[standard]", "uvicorn") for ln in lines if not ln.startswith("psycopg")]
    with tempfile.TemporaryDirectory() as tmp:
        wanted = Path(tmp) / "requirements.txt"
        wanted.write_text("\n".join(lines) + "\n", encoding="utf-8")
        uv = shutil.which("uv") or shutil.which("uv", path=str(Path.home() / ".local/bin"))
        command = [uv, "pip", "install", "--python", sys.executable] if uv else [sys.executable, "-m", "pip", "install"]
        _run([*command, "-r", str(wanted)], None if show else INSTALL_TIMEOUT, show)


def backup_database() -> None:
    source = ROOT / "studio.db"
    if not source.exists():
        return
    folder = ROOT / "respaldos"
    folder.mkdir(mode=0o700, exist_ok=True)
    target = folder / f"studio_{datetime.now():%Y%m%d_%H%M%S}.db"
    with sqlite3.connect(source) as origin, sqlite3.connect(target) as copy:
        origin.backup(copy)
    target.chmod(0o600)


def update() -> dict:
    if not _lock.acquire(blocking=False):
        raise UpdateError("Ya hay una actualización en curso.")
    try:
        remote = _fetch()
        previous = _git("rev-parse", "HEAD")
        if _git("rev-list", "--count", f"HEAD..{remote}") == "0":
            return {"actualizado": False, "version": _version()}
        if _git("status", "--porcelain", "--untracked-files=no"):
            raise UpdateError("Hay archivos del programa modificados en este equipo; no se actualizó para no perderlos.")
        needs_install = bool(_git("diff", "--name-only", "HEAD", remote, "--", "requirements.txt"))
        backup_database()
        _git("merge", "--ff-only", "--quiet", remote)
        try:
            if needs_install:
                install_requirements()
            _run([sys.executable, "-c", "import backend.main"], GIT_TIMEOUT)
        except UpdateError as exc:
            _git("reset", "--hard", "--quiet", previous)
            if needs_install:
                install_requirements()
            raise UpdateError(f"La versión nueva falló y se volvió a la anterior. {exc}") from exc
        return {"actualizado": True, "version": _version()}
    finally:
        _lock.release()


def restart_soon() -> None:
    """Reemplaza este proceso por otro igual, con el código nuevo (sirve con systemd y sin él)."""
    threading.Timer(RESTART_DELAY, lambda: os.execv(sys.executable, [sys.executable, *sys.orig_argv[1:]])).start()


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["deps"]:
            install_requirements(show=True)
        else:
            result = update()
            print(("Actualizado a " if result["actualizado"] else "Ya estaba al día: ") + result["version"])
    except UpdateError as error:
        sys.exit(f"ERROR: {error}")
