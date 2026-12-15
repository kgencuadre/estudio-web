#!/usr/bin/env bash
# Actualiza desde la terminal y reinicia la web.
cd "$(dirname "$0")/.." || exit 1
.venv/bin/python -m backend.updater || exit 1
if systemctl --user is-active --quiet estudio-servidor.service 2>/dev/null; then
  systemctl --user restart estudio-servidor.service && echo "Web reiniciada."
else
  echo "Reinicia la web: Ctrl+C donde esté abierta y luego  bash scripts/arrancar.sh"
fi
