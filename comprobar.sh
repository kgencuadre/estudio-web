#!/bin/bash
# Comprueba todo: pruebas de Python, tipos y compilación de la web. Se detiene al primer error.
set -euo pipefail
cd "$(dirname "$0")"

PY=.venv-mac/bin/python
[ -x "$PY" ] || PY=.venv/bin/python

echo "== Pruebas de Python, con cobertura mínima (total 70 %, cada archivo de rutas 60 %)"
salida="$(mktemp -d)"
trap 'rm -rf "$salida"' EXIT
export COVERAGE_FILE="$salida/cobertura"
"$PY" -c "import pytest_cov" || { echo "Falta pytest-cov en $PY"; exit 1; }
"$PY" -m pytest -q -x -p no:cacheprovider --cov=backend --cov-report=term:skip-covered --cov-fail-under=70 tests
for ruta in backend/routers/*.py; do
  "$PY" -m coverage report --include="$ruta" --fail-under=60 > /dev/null ||
    { echo "Cobertura de $ruta por debajo del 60 %"; exit 1; }
done

echo "== Contraste de la base de diseño"
node --test tests/tema.test.mjs tests/palabras.test.mjs

echo "== Tipos de la web"
(cd frontend && npx --no-install tsc --noEmit -p tsconfig.json)

echo "== Compilación de la web (en una carpeta temporal: no toca frontend/dist)"
(cd frontend && npm run build -- --outDir "$salida/web" --emptyOutDir)

echo "== La web publicada (frontend/dist) es la del código actual"
diff -rq "$salida/web" frontend/dist > /dev/null ||
  { echo "frontend/dist está atrasada: ejecuta (cd frontend && npm run build) y confírmala"; exit 1; }

echo "Todo en verde."
