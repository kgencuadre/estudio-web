#!/usr/bin/env bash
# Instalar desde cero (dentro de la carpeta clonada):   bash instalar.sh
# Convertir una instalación que ya existe:              bash instalar.sh --adoptar /ruta/a/la/carpeta
set -euo pipefail

SERVICIO="estudio-servidor.service"
AQUI="$(cd "$(dirname "$0")" && pwd)"
case "${PREFIX:-}" in *com.termux*) TERMUX=1 ;; *) TERMUX=0 ;; esac

error() { echo "ERROR: $*" >&2; exit 1; }

requisitos() {
  if [ "$TERMUX" = 1 ]; then
    pkg install -y python git rust binutils clang make pkg-config libjpeg-turbo libffi openssl \
      python-pillow python-cryptography
  else
    command -v git >/dev/null && python3 -c 'import venv, ensurepip' 2>/dev/null \
      || command -v uv >/dev/null \
      || error "faltan paquetes. Ejecuta: sudo apt install git python3 python3-venv"
  fi
}

tailscale_opcional() {
  # Tailscale Funnel (opcional): da una dirección HTTPS pública desde Ajustes. Nada se instala sin preguntar.
  command -v tailscale >/dev/null && return 0
  if [ "$TERMUX" = 1 ]; then
    # La app de Tailscale para Android no publica webs; en Termux se usa el tailscaled de este repositorio (sin root).
    echo "Tailscale Funnel en Termux (opcional, sin probar en un móvil real): https://github.com/bropines/tailscale-termux-cli"
    if [ -t 0 ] && command -v curl >/dev/null; then
      read -rp "¿Instalarlo ahora (descarga y ejecuta el instalador de ese repositorio)? [s/N]: " si
      if [ "$si" = "s" ] || [ "$si" = "S" ]; then
        curl -fsSL https://raw.githubusercontent.com/bropines/tailscale-termux-cli/main/remote-install.sh | bash \
          || echo "No se pudo instalar Tailscale; el resto sigue igual."
        echo "Después ejecuta: tailscale up   (inicia sesión una vez)"
      fi
    fi
  elif [ -t 0 ] && command -v curl >/dev/null; then
    read -rp "Tailscale (dirección pública HTTPS desde Ajustes) no está instalado. ¿Instalarlo ahora? [s/N]: " si
    if [ "$si" = "s" ] || [ "$si" = "S" ]; then
      curl -fsSL https://tailscale.com/install.sh | sh || echo "No se pudo instalar Tailscale; el resto sigue igual."
      echo "Después ejecuta: sudo tailscale up   (inicia sesión una vez)"
    fi
  else
    echo "Tailscale Funnel (opcional): instala Tailscale desde https://tailscale.com/download e inicia sesión."
  fi
}

adoptar() {
  local destino url respaldo
  destino="$(cd "$1" && pwd)" || error "la carpeta no existe"
  [ -f "$destino/backend/main.py" ] && [ -f "$destino/.env" ] || error "$destino no parece la carpeta del estudio"
  [ ! -e "$destino/.git" ] || error "esa carpeta ya está conectada. Usa: bash scripts/actualizar.sh"
  url="$(git -C "$AQUI" remote get-url origin)"
  read -rp "Se actualizará $destino. ¿Seguir? [s/N]: " si
  [ "$si" = "s" ] || [ "$si" = "S" ] || error "cancelado. No se ha cambiado nada."
  respaldo="$(dirname "$destino")/respaldo_estudio_$(date +%Y%m%d_%H%M%S).tar.gz"
  (umask 077 && tar -czf "$respaldo" --exclude=.venv --exclude=node_modules -C "$destino" .)
  echo "Copia de seguridad (contiene tus claves): $respaldo"
  git -C "$destino" init --quiet --initial-branch=main
  git -C "$destino" remote add origin "$url"
  git -C "$destino" fetch --quiet origin main
  rm -rf "$destino/frontend/dist"
  git -C "$destino" reset --hard --quiet origin/main
  git -C "$destino" branch --quiet --set-upstream-to=origin/main
  AQUI="$destino"
}

requisitos
tailscale_opcional
if [ "${1:-}" = "--adoptar" ]; then
  adoptar "${2:-$(systemctl --user show -p WorkingDirectory --value "$SERVICIO" 2>/dev/null || true)}"
elif [ -n "${1:-}" ]; then
  error "opción desconocida: $1"
fi
cd "$AQUI"

if [ ! -x .venv/bin/python ]; then
  echo "Creando el entorno de Python..."
  if [ "$TERMUX" = 1 ]; then python -m venv --system-site-packages .venv
  elif python3 -c 'import ensurepip' 2>/dev/null; then python3 -m venv .venv
  else uv venv .venv; fi
fi
echo "Instalando librerías (en el móvil puede tardar bastante)..."
.venv/bin/python -m backend.updater deps

CLAVE=""
if [ ! -f .env ]; then
  CLAVE="$(.venv/bin/python - <<'PY'
import os, re, secrets
text = open(".env.example", encoding="utf-8").read()
password = secrets.token_urlsafe(12)
values = {"ADMIN_PASSWORD": password, "ADMIN_SECRET": secrets.token_hex(32), "DATABASE_URL": "", "UPLOAD_DIR": ""}
for key, value in values.items():
    line = f"{key}={value}" if value else f"# {key}="
    text = re.sub(rf"(?m)^{key}=.*$", line, text)
with os.fdopen(os.open(".env", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as out:
    out.write(text)
print(password)
PY
)"
fi

if [ "$TERMUX" = 0 ] && systemctl --user show-environment >/dev/null 2>&1; then
  if ! systemctl --user cat "$SERVICIO" >/dev/null 2>&1; then
    mkdir -p "$HOME/.config/systemd/user"
    cat > "$HOME/.config/systemd/user/$SERVICIO" <<UNIDAD
[Unit]
Description=Web del estudio
After=network-online.target

[Service]
WorkingDirectory=$AQUI
ExecStart=/usr/bin/env bash "$AQUI/scripts/arrancar.sh"
Restart=on-failure

[Install]
WantedBy=default.target
UNIDAD
    systemctl --user daemon-reload
    systemctl --user enable --quiet "$SERVICIO"
  fi
  systemctl --user restart "$SERVICIO"
  echo "Web en marcha: http://localhost:8000"
  echo "Para que arranque sin iniciar sesión: sudo loginctl enable-linger $USER"
elif [ "$TERMUX" = 1 ]; then
  mkdir -p "$HOME/.termux/boot"
  cat > "$HOME/.termux/boot/estudio-servidor" <<BOOT
#!/data/data/com.termux/files/usr/bin/sh
termux-wake-lock
bash "$AQUI/scripts/arrancar.sh" >> "$AQUI/servidor.log" 2>&1 &
BOOT
  chmod +x "$HOME/.termux/boot/estudio-servidor"
  echo "Arranque automático configurado para Termux:Boot (~/.termux/boot/estudio-servidor)."
  echo "Para arrancar la web ahora:  bash scripts/arrancar.sh"
else
  echo "Para arrancar la web:  bash scripts/arrancar.sh"
fi
if [ -n "$CLAVE" ]; then
  echo
  echo "Contraseña del panel (/admin): $CLAVE"
  echo "Las claves de IA, correo y mensajería van en el archivo .env"
fi
