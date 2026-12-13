#!/usr/bin/env bash
echo "=== Reiniciando Servidor del Estudio ==="
systemctl --user restart estudio-servidor.service
systemctl --user --no-pager status estudio-servidor.service
echo ""
echo "Servidor reiniciado correctamente."
read -rp "Presiona Enter para cerrar..."
