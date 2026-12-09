#!/bin/sh
# Entrypoint del servicio Compose `firmas`: job one-shot en bucle (intervalo configurable).
set -eu

INTERVAL="${FIRMAS_INTERVAL_SECONDS:-300}"
TSX="./node_modules/.bin/tsx"

echo "[firmas] entrypoint | interval=${INTERVAL}s | cwd=$(pwd)"

while true; do
  echo "[firmas] $(date -u +%Y-%m-%dT%H:%M:%SZ) inicio de ciclo"
  if "${TSX}" --tsconfig tsconfig.firmas.json server/nohup/app.ts; then
    echo "[firmas] ciclo OK"
  else
    code=$?
    echo "[firmas] ciclo con error (exit ${code}); se reintenta en el siguiente intervalo"
  fi
  echo "[firmas] esperando ${INTERVAL}s"
  sleep "${INTERVAL}"
done
