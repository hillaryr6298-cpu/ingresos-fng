#!/usr/bin/env bash
# Instala o actualiza Ingresos FNG en el servidor (cuenta SSH, sin permisos de administrador). Se puede correr varias veces.
#   - código en ~/ingresos-fng (clon del repositorio)
#   - servidor/.env debe existir antes (lo crea pedir-env.sh)
#   - servicio systemd de usuario `ingresos-fng` en 127.0.0.1:3220 y respaldo diario
#   - RAMA=<rama> para instalar otra rama que no sea main (pruebas antes del cambio)
set -euo pipefail
export PATH="/home/arturo-erp-system/.nvm/versions/node/v24.18.0/bin:$PATH"
REPO="https://github.com/hillaryr6298-cpu/ingresos-fng.git"
RAMA="${RAMA:-main}"
DIR="$HOME/ingresos-fng"

if [ ! -d "$DIR/.git" ]; then git clone --depth 50 --branch "$RAMA" "$REPO" "$DIR"
else git -C "$DIR" fetch --depth 50 origin "$RAMA" && git -C "$DIR" checkout -q -B "$RAMA" FETCH_HEAD; fi
cd "$DIR/servidor"
[ -f .env ] || { echo "Falta $DIR/servidor/.env (correr pedir-env.sh)"; exit 1; }
chmod 600 .env
npm ci --omit=dev --no-audit --no-fund
node src/esquema.js

UNIDADES="$HOME/.config/systemd/user"
mkdir -p "$UNIDADES"
cp despliegue/ingresos-fng.service despliegue/ingresos-fng-respaldo.service despliegue/ingresos-fng-respaldo.timer "$UNIDADES/"
systemctl --user daemon-reload
systemctl --user enable --now ingresos-fng-respaldo.timer
systemctl --user enable ingresos-fng.service
systemctl --user restart ingresos-fng.service
sleep 2
systemctl --user --no-pager --lines=5 status ingresos-fng.service || true
curl -fsS http://127.0.0.1:3220/salud && echo
