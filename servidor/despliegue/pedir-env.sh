#!/usr/bin/env bash
# Crea ~/ingresos-fng/servidor/.env preguntando el usuario y la contraseña de la base (la contraseña no se muestra ni queda en el historial).
# Uso (lo corre el dueño en su terminal):  ssh -t arturo-erp-system@2.25.89.210 bash ingresos-fng/servidor/despliegue/pedir-env.sh
set -euo pipefail
umask 077
DESTINO="$HOME/ingresos-fng/servidor"
mkdir -p "$DESTINO"
read -r -p "Nombre de la base [ingresos_fng]: " BD; BD="${BD:-ingresos_fng}"
read -r -p "Usuario de la base: " USUARIO
read -r -s -p "Contraseña de la base (no se ve al escribir): " CLAVE; echo
cat > "$DESTINO/.env" <<EOF
MYSQL_SOCKET=/var/run/mysqld/mysqld.sock
MYSQL_DATABASE=$BD
MYSQL_USER=$USUARIO
MYSQL_PASSWORD=$CLAVE
PUERTO=3220
ORIGENES=app://ingresos
EOF
chmod 600 "$DESTINO/.env"
if MYSQL_PWD="$CLAVE" mysql --socket=/var/run/mysqld/mysqld.sock -u"$USUARIO" -e "SELECT 1" "$BD" >/dev/null 2>&1; then
  echo "Listo: la base respondió con esos datos."
else
  echo "Guardado, pero la base NO respondió con esos datos. Revise el usuario y la contraseña en CloudPanel y vuelva a correrlo."
fi
