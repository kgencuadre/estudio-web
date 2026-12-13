#!/bin/bash
# Comprueba todo: pruebas de Python, tipos y compilación de la web. Se detiene al primer error.
set -euo pipefail
cd "$(dirname "$0")"

PY=.venv-mac/bin/python
[ -x "$PY" ] || PY=.venv/bin/python

echo "== Pruebas de Python"
"$PY" -m pytest -q -x -p no:cacheprovider tests

echo "== Tipos de la web"
(cd frontend && npx --no-install tsc --noEmit -p tsconfig.json)

echo "== Compilación de la web (en una carpeta temporal: no toca frontend/dist)"
salida="$(mktemp -d)"
trap 'rm -rf "$salida"' EXIT
(cd frontend && npm run build -- --outDir "$salida" --emptyOutDir)

echo "Todo en verde."
