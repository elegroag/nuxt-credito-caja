#!/bin/sh
# Entrypoint del servicio Compose `pagares`: sync + descarga PDF en bucle.
set -eu

INTERVAL="${PAGARES_INTERVAL_SECONDS:-300}"
TSX="./node_modules/.bin/tsx"

echo "[pagares] entrypoint | interval=${INTERVAL}s | cwd=$(pwd)"

while true; do
  echo "[pagares] $(date -u +%Y-%m-%dT%H:%M:%SZ) inicio de ciclo"
  if "${TSX}" --tsconfig tsconfig.firmas.json server/nohup/pagares-app.ts; then
    echo "[pagares] ciclo OK"
  else
    code=$?
    echo "[pagares] ciclo con error (exit ${code}); se reintenta en el siguiente intervalo"
  fi
  echo "[pagares] esperando ${INTERVAL}s"
  sleep "${INTERVAL}"
done
