#!/usr/bin/env bash
# Respaldo diario de la base de Ingresos FNG: ~/respaldos/ingresos-fng/ingresos_fng_AAAAMMDD_HHMM.sql.gz, se guardan 30 días.
# Las credenciales salen de servidor/.env y viajan a mysqldump en un archivo temporal privado (no en la línea de comandos).
set -euo pipefail
umask 077
DIR_ENV="$(cd "$(dirname "$0")/.." && pwd)"
ENV="$DIR_ENV/.env"
DESTINO="$HOME/respaldos/ingresos-fng"
mkdir -p "$DESTINO"

valor() { grep -E "^$1=" "$ENV" | tail -1 | cut -d= -f2- | sed -E "s/^['\"](.*)['\"]$/\1/"; }
BD="$(valor MYSQL_DATABASE)"; BD="${BD:-ingresos_fng}"
SOCKET="$(valor MYSQL_SOCKET)"

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
{
  echo "[client]"
  echo "user=$(valor MYSQL_USER)"
  echo "password=$(valor MYSQL_PASSWORD)"
  if [ -n "$SOCKET" ]; then echo "socket=$SOCKET"; else echo "host=$(valor MYSQL_HOST)"; fi
} > "$TMP"

ARCHIVO="$DESTINO/${BD}_$(date +%Y%m%d_%H%M).sql.gz"
mysqldump --defaults-extra-file="$TMP" --single-transaction --no-tablespaces --routines --default-character-set=utf8mb4 "$BD" | gzip -9 > "$ARCHIVO"
find "$DESTINO" -name "${BD}_*.sql.gz" -mtime +30 -delete
echo "Respaldo: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"
