#!/usr/bin/env bash
# Crea la primera cuenta de administrador (y los catálogos iniciales) en el servidor.
# La contraseña se escribe aquí y no se muestra; no queda en el historial.
# Uso: ssh -t arturo-erp-system@2.25.89.210 bash ingresos-fng/servidor/despliegue/crear-admin.sh
set -euo pipefail
export PATH="/home/arturo-erp-system/.nvm/versions/node/v24.18.0/bin:$PATH"
cd "$HOME/ingresos-fng/servidor"

read -r -p "Correo del administrador: " FNG_ADMIN_EMAIL
read -r -p "Nombre: " FNG_ADMIN_NOMBRE
echo "La contraseña: al menos 12 caracteres, sin partes del nombre ni del correo."
read -r -s -p "Contraseña: " FNG_ADMIN_PASSWORD; echo
read -r -s -p "Repítala: " OTRA; echo
if [ "$FNG_ADMIN_PASSWORD" != "$OTRA" ]; then echo "No coinciden. No se creó nada."; exit 1; fi
unset OTRA
export FNG_ADMIN_EMAIL FNG_ADMIN_NOMBRE FNG_ADMIN_PASSWORD
node migracion/arrancar.mjs
