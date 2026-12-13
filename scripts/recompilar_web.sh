#!/usr/bin/env bash
set -e
export NVM_DIR="$HOME/.config/nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

echo "=== Recompilando Frontend (npm run build) ==="
cd "$(dirname "$0")/../frontend" || exit 1
npm run build

echo ""
echo "=== Reiniciando servidor para aplicar cambios ==="
systemctl --user restart estudio-servidor.service
echo "✓ Recompilación y reinicio completados."
read -rp "Presiona Enter para cerrar..."
