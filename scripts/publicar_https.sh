#!/usr/bin/env bash
# Exponer el servidor local por HTTPS para verificar webhooks de WhatsApp / Instagram (P081).
# Uso:
#   ./scripts/publicar_https.sh cloudflare [nombre_tunel]
#   ./scripts/publicar_https.sh tailscale [puerto]
#   ./scripts/publicar_https.sh ngrok [puerto]
#   ./scripts/publicar_https.sh --help

set -euo pipefail

MODO="${1:-}"
ARG2="${2:-}"
PUERTO="${PORT:-8000}"

mostrar_ayuda() {
  cat <<'EOF'
Publicar el servidor por HTTPS (para webhooks de Meta / BSP)

Modos disponibles:
  cloudflare [tunel]   Usa Cloudflare Tunnel:
                       - Con nombre de túnel (recomendado en producción con dominio propio):
                         cloudflared tunnel run <tunel>
                       - Sin dominio aún (túnel rápido temporal de pruebas):
                         cloudflared tunnel --url http://127.0.0.1:8000
  tailscale [puerto]   Usa Tailscale Funnel (HTTPS fijo de tu máquina en la red Tailscale):
                       tailscale funnel <puerto>
  ngrok [puerto]       Usa ngrok (HTTPS temporal para pruebas locales):
                       ngrok http <puerto>

Después de obtener la URL HTTPS (ej. https://tu-direccion.ejemplo):
  1. Webhook de WhatsApp:  https://<tu-direccion>/api/whatsapp/webhook
  2. Webhook de Instagram: https://<tu-direccion>/api/instagram/webhook
  3. Escribe el Token de verificación y las claves en el panel (Ajustes -> Conexiones).
EOF
}

verificar_binario() {
  local bin="$1"
  local guia="$2"
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "No está instalado '$bin'."
    echo "Instalación sugerida: $guia"
    exit 1
  fi
}

case "$MODO" in
  ""|-h|--help|ayuda)
    mostrar_ayuda
    exit 0
    ;;
  cloudflare)
    verificar_binario "cloudflared" "brew install cloudflared"
    if [ -n "$ARG2" ]; then
      echo "Iniciando Cloudflare Tunnel '$ARG2'..."
      echo "Webhook WhatsApp: https://<tu-dominio>/api/whatsapp/webhook"
      exec cloudflared tunnel run "$ARG2"
    else
      echo "Iniciando túnel rápido de Cloudflare hacia http://127.0.0.1:${PUERTO} (sin dominio propio)..."
      echo "Copia la URL https://*.trycloudflare.com que aparezca y agrega /api/whatsapp/webhook"
      exec cloudflared tunnel --url "http://127.0.0.1:${PUERTO}"
    fi
    ;;
  tailscale)
    PUERTO="${ARG2:-$PUERTO}"
    verificar_binario "tailscale" "brew install --cask tailscale (y activar Funnel en tu tailnet)"
    echo "Activando Tailscale Funnel en el puerto ${PUERTO}..."
    echo "Agrega /api/whatsapp/webhook a la URL *.ts.net que muestre Tailscale."
    exec tailscale funnel "$PUERTO"
    ;;
  ngrok)
    PUERTO="${ARG2:-$PUERTO}"
    verificar_binario "ngrok" "brew install ngrok/ngrok/ngrok"
    echo "Iniciando ngrok hacia el puerto ${PUERTO}..."
    echo "Copia la URL https:// que muestre ngrok y agrega /api/whatsapp/webhook"
    exec ngrok http "$PUERTO"
    ;;
  *)
    echo "Modo desconocido: $MODO"
    echo
    mostrar_ayuda
    exit 1
    ;;
esac
