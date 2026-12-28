# Servidor de Ingresos FNG

API propia que reemplaza a Appwrite. Corre en el VPS de Proplastic como servicio aparte; no toca nada del sistema de Proplastic.

```
App de escritorio (app://ingresos)  --HTTPS + token-->  https://fng.proplastic.com.mx  (CloudPanel, reverse proxy)
                                                         --> 127.0.0.1:3220  servicio systemd de usuario `ingresos-fng`
                                                         --> MySQL, base `ingresos_fng` (usuario propio, solo esa base)
```

- La lógica de negocio es la de siempre (`appwrite/functions/*`); aquí se le da `tdb` y `users` sobre MySQL (`src/tdb.js`, `src/acceso.js`).
- Rutas: `POST/GET/DELETE /sesion`, `POST /api`, `GET /filas/:tabla[/:id]`, `GET /cambios?desde=`, `GET /salud` (ver `src/app.js`).
- Contraseñas con argon2id; sesiones de 1 año, máximo 3 por persona; 10 intentos fallidos en 15 min bloquean ese correo un rato.

## Pruebas (en la PC, con el MySQL de Laragon)

```
cd servidor
npm ci
npm test        # crea y borra bases ingresos_fng_prueba_* (root sin contraseña en 127.0.0.1; se cambia con MYSQL_PRUEBAS_*)
```

## Instalar o actualizar en el servidor

1. En CloudPanel: sitio "Reverse Proxy" `fng.proplastic.com.mx` → `http://127.0.0.1:3220` con certificado; base `ingresos_fng` con su usuario.
2. Primera vez: `servidor/.env` lo crea el dueño con `ssh -t arturo-erp-system@2.25.89.210 bash ingresos-fng/servidor/despliegue/pedir-env.sh` (la contraseña no pasa por el chat ni queda en el historial).
3. `bash ~/ingresos-fng/servidor/despliegue/instalar.sh` (clona o actualiza, instala dependencias, crea tablas, reinicia el servicio, activa el respaldo).

Revisar: `systemctl --user status ingresos-fng` · `journalctl --user -u ingresos-fng -n 50` · `curl http://127.0.0.1:3220/salud`.

## Respaldos

Cada día a las 02:30: `~/respaldos/ingresos-fng/ingresos_fng_AAAAMMDD_HHMM.sql.gz`, se guardan 30 días. A mano: `bash ~/ingresos-fng/servidor/despliegue/respaldo.sh`.
Restaurar: `gunzip -c archivo.sql.gz | mysql ingresos_fng` (con el usuario de la base).

## Migración desde Appwrite (una sola vez)

1. En la PC: `node migracion/exportar-appwrite.mjs --llave <archivo con la API key de solo lectura> --salida <archivo.json>`.
2. Copiar el JSON al servidor y ahí: `node migracion/importar.mjs --archivo <archivo.json> --solo-contar`, luego sin `--solo-contar`.
3. Se puede repetir el día del cambio para traer lo capturado en medio: no duplica.
