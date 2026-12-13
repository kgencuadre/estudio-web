"""Cambio de la contraseña del panel: se guarda en .env y vale sin reiniciar."""
import os
import re
import tempfile

from backend.config import BASE_DIR, settings

ENV_FILE = BASE_DIR / ".env"
MIN_LENGTH = 10
MAX_LENGTH = 128
# Estos caracteres se interpretan de forma distinta al leer .env.
FORBIDDEN = re.compile(r"""["'\\$\x00-\x1f\x7f]""")


class PasswordError(ValueError):
    pass


def change_password(new: str) -> None:
    if not MIN_LENGTH <= len(new) <= MAX_LENGTH or new != new.strip():
        raise PasswordError(f"Usa entre {MIN_LENGTH} y {MAX_LENGTH} caracteres, sin espacios al principio o al final.")
    if FORBIDDEN.search(new):
        raise PasswordError("No uses comillas, barra invertida (\\) ni el signo $.")
    if "ADMIN_PASSWORD" in os.environ:
        raise PasswordError("La contraseña la fija el sistema (variable ADMIN_PASSWORD); cámbiala allí.")
    _write_env(new)
    settings.ADMIN_PASSWORD = new


def _write_env(new: str) -> None:
    text = ENV_FILE.read_text(encoding="utf-8") if ENV_FILE.exists() else ""
    kept = [line for line in text.splitlines() if not re.match(r"\s*(export\s+)?ADMIN_PASSWORD\s*=", line)]
    position = next(
        (i for i, line in enumerate(text.splitlines()) if re.match(r"\s*(export\s+)?ADMIN_PASSWORD\s*=", line)),
        len(kept),
    )
    lines = [*kept[:position], f'ADMIN_PASSWORD="{new}"', *kept[position:]]
    # Archivo temporal (0600) y reemplazo: nunca queda un .env a medias.
    handle, temporary = tempfile.mkstemp(dir=ENV_FILE.parent, prefix=".env.")
    with os.fdopen(handle, "w", encoding="utf-8") as out:
        out.write("\n".join(lines) + "\n")
    os.replace(temporary, ENV_FILE)
