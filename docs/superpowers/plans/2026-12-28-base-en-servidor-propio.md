# Ingresos FNG en servidor propio: plan

> Para agentes: ejecutar con superpowers:executing-plans (en línea). Pasos con casillas.

**Meta:** reemplazar Appwrite por una API propia en Node + MySQL en el VPS y empaquetar las pantallas en la app de escritorio.

**Arquitectura:** las Functions actuales (`appwrite/functions/*`) se quedan como lógica de negocio; se les da un `tdb` y un `users` sobre MySQL. Un servidor `node:http` en `servidor/` expone sesión, `/api`, lecturas y cambios. El sitio cambia su `src/lib/appwrite.ts` por un cliente de esa API con la misma forma.

**Tecnología:** Node 24 (quita tipos de `.ts` solo), `mysql2`, `@node-rs/argon2`, Preact/Vite, Electron 45.

**Spec:** `docs/superpowers/specs/2026-12-28-base-en-servidor-propio-design.md`

## Restricciones globales

- Dirección pública: `https://fng.proplastic.com.mx`; servicio en `127.0.0.1:3220`.
- Origen de la app de escritorio: `app://ingresos`.
- Base `ingresos_fng`, utf8mb4. Ningún secreto en el repositorio.
- Sesión 1 año, máximo 3 por usuario; contraseña mínima 12 (`validarPassword`).
- Las 59 pruebas de Functions y las 94 del sitio siguen pasando.

## Revisión (casos que las pruebas deben cubrir)

1. Dos guardados simultáneos del mismo ingreso: uno gana, el otro recibe 409 con el registro actual.
2. Consulta no puede leer `sueldos` ni `auditoria` por `/filas` (403).
3. Token vencido, de usuario desactivado o tras cambio de contraseña: 401.
4. Muchos intentos fallidos de inicio de sesión: 429.
5. Migración repetida: no duplica y conserva ids.

---

### Tarea 1: sacar a las Functions de Appwrite

**Archivos:** `appwrite/functions/_comun/comun.js`, nuevo `appwrite/functions/_comun/consultas.js`, cada `appwrite/functions/*/src/main.js`, `package.json`.

- [ ] `consultas.js` exporta `ID.unique()` (20 hex) y `Query` (`equal`, `startsWith`, `limit`, `cursorAfter`, `orderAsc`, `orderDesc`) con el mismo JSON que Appwrite, y `leerConsultas(queries)`.
- [ ] `comun.js` deja de importar `node-appwrite`; se quitan `clientes`, `verificarPasswordReal`, `envolver`; se quitan los `export default envolver(...)`.
- [ ] Prueba: `npm run test:functions` sigue en 59/59.

### Tarea 2: esquema y adaptador `tdb` sobre MySQL

**Archivos:** `servidor/package.json`, `servidor/esquema.sql`, `servidor/src/bd.js`, `servidor/src/tdb.js`, `servidor/test/tdb.test.js`.

- Produce: `crearTdb(pool) -> { getRow, createRow, updateRow, deleteRow, incrementRowColumn, listRows }` con errores `{ code: 404 | 409 | 400 }` como Appwrite; filas con `$id`; `alias` como arreglo; `fecha_ingreso` y `ts` como `YYYY-MM-DDTHH:mm:ss.sss+00:00`.
- [ ] Prueba de contrato (contra MySQL local `ingresos_fng_test`): crear/leer/actualizar/borrar, único `nombre_norm+fecha_ingreso` → 409, `incrementRowColumn` con `max` → 400, `listRows` con equal/startsWith/limit/cursorAfter/orderDesc.
- [ ] Prueba: las Functions de ingresos corren contra el adaptador real (crear, actualizar con versión vieja → 409, anular, importar).

### Tarea 3: usuarios, contraseñas y sesiones

**Archivos:** `servidor/src/usuarios.js`, `servidor/src/sesiones.js`, `servidor/src/politica.js`, pruebas.

- Produce: `crearUsers(pool)` con la interfaz de `crearFakeUsers`; `iniciarSesion(email, pass, ip)`, `validarToken(token)`, `cerrarSesion(token)`, `verificarPassword(email, pass)`.
- [ ] Pruebas: hash argon2id; hash importado de Appwrite (argon2) verifica y se reescribe; 4ª sesión borra la más vieja; desactivar/cambiar contraseña invalida tokens; 10 fallos en 15 min → 429; contraseña con el nombre o el correo → rechazo.

### Tarea 4: servidor HTTP

**Archivos:** `servidor/src/app.js`, `servidor/src/index.js`, `servidor/test/http.test.js`.

- Rutas: `POST/GET/DELETE /sesion`, `POST /api`, `GET /filas/:tabla`, `GET /cambios`, `GET /salud`. CORS solo `app://ingresos` (y `http://localhost:5173` si `DEV=1`). Cuerpo máx. 2 MB.
- [ ] Pruebas: flujo completo con token; permisos de lectura por rol; 401 sin token; `/cambios` devuelve lo modificado.

### Tarea 5: migración desde Appwrite

**Archivo:** `servidor/migrar-desde-appwrite.mjs`.

- Lee la llave de `APPWRITE_KEY_FILE`; nunca la imprime. `--solo-contar` no escribe. Inserta o actualiza por id. Usuarios: solo los que tienen perfil; guarda hash y algoritmo. Al final compara conteos.

### Tarea 6: el sitio habla con la puerta

**Archivos:** `src/lib/appwrite.ts` (reemplazo), `src/lib/config.ts`, `index.html` (CSP), `package.json` (quitar `appwrite`).

- [ ] Misma forma: `account.get/createEmailPasswordSession/deleteSession`, `tdb.listRows/getRow`, `functions.createExecution`, `client.subscribe` (sondeo a `/cambios` cada 15 s), `Query`.
- [ ] `npm test` y `npm run build` en verde.

### Tarea 7: app de escritorio con las pantallas adentro

**Archivos:** `desktop/main.js`, `desktop/seguridad.js`, `desktop/config.json`, `desktop/electron-builder.yml`, `desktop/package.json` (2.0.0), `.github/workflows/escritorio.yml`, pruebas.

- [ ] Protocolo `app://ingresos` sirve `desktop/sitio/` (copia de `dist/`); navegación limitada a ese origen; enlaces https externos al navegador.
- [ ] El flujo de GitHub construye el sitio y lo copia antes de empaquetar.

### Tarea 8: operación

**Archivos:** `servidor/despliegue/ingresos-fng.service`, `servidor/despliegue/respaldo.sh`, `servidor/despliegue/respaldo.{service,timer}`, `servidor/despliegue/instalar.sh`, `servidor/README.md`, `.github/workflows/desplegar.yml` (aviso), `aviso/index.html`; quitar scripts de administración de Appwrite y `verificar-vivo.yml`.

### Tarea 9: subir y cortar (con el dueño)

- [ ] DNS, sitio y base en CloudPanel (dueño). `.env` con contraseña escrita por el dueño.
- [ ] Instalar servicio, crear esquema, migrar en modo contar, migrar, probar con la app apuntando a la puerta.
- [ ] Corte: segunda migración, publicar 2.0.0, aviso en GitHub Pages.
