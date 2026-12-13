#!/usr/bin/env bash
# Arranca la web (Linux o Termux). Puerto: PUERTO=8000
cd "$(dirname "$0")/.." || exit 1
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock
exec .venv/bin/python -m uvicorn backend.main:app --host 0.0.0.0 --port "${PUERTO:-8000}"
