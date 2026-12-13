#!/usr/bin/env bash
echo "=== Iniciando Servidor del Estudio ==="
systemctl --user start estudio-servidor.service
systemctl --user --no-pager status estudio-servidor.service
echo ""
echo "Web disponible en: http://localhost:8000"
echo "Panel disponible en: http://localhost:8000/admin"
read -rp "Presiona Enter para cerrar..."
