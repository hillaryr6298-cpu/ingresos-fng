# Ingresos FNG: datos en el servidor propio (sin Appwrite)

Fecha: 2026-12-28. Estado: aprobado por el dueño el 2026-12-28 (dirección: fng.proplastic.com.mx).

## Por qué

Hoy los datos, los inicios de sesión y la lógica que guarda viven en Appwrite Cloud (plan gratis, San Francisco), en un proyecto que comparte con otro sistema. El plan gratis no tiene respaldos automáticos y las pantallas están publicadas en internet (GitHub Pages). El dueño quiere que la base de datos viva en el servidor propio (el VPS donde corre `sistema.proplastic.com.mx`) y que todo lo demás sea interno: las pantallas dentro de la app de escritorio, sin sitio público.

Uso esperado: pocas personas, todas en Monterrey, no necesariamente en la misma red. Carga mínima.

## Metas

- Los datos (ingresos, sueldos, catálogos, usuarios, auditoría) quedan en una base MySQL propia en el VPS, separada de la de Proplastic.
- La app de escritorio trae las pantallas adentro y solo habla con una "puerta" (API) propia en el VPS.
- Todo lo que hoy hace el programa sigue igual para quien lo usa: roles, sueldos ocultos para Consulta, anular con motivo, auditoría, importar Excel, gráficas, evitar que dos personas se pisen, cambio de contraseña obligatorio con contraseña temporal.
- Los usuarios entran con su misma contraseña de hoy (si Appwrite entrega los hashes; ver Riesgos).
- Respaldo diario automático de la base.

## No metas

- No se cambia el diseño de las pantallas ni se agregan funciones.
- No se toca el sistema de Proplastic (ni su código, ni su base, ni su configuración de nginx).
- No se borra nada de Appwrite: el otro sistema que vive en ese proyecto sigue igual; las tablas `ing_*` solo dejan de usarse.

## Anti-metas (sería un fracaso aunque funcione)

- Que la app de escritorio lleve la contraseña de MySQL o se conecte directo a la base.
- Que abrir el puerto 3306 a internet sea parte de la solución.
- Que un error en la puerta pueda tumbar o frenar el sistema de Proplastic.
- Que durante el cambio se capture en Appwrite algo que no llegue a la base nueva.

## Enfoques considerados

1. **Servicio aparte en Node, en el mismo VPS (elegido por el dueño).** Reutiliza casi sin cambios la lógica que ya existe (`appwrite/functions/*`), que está escrita contra una interfaz pequeña (`getRow`, `listRows`, `createRow`, `updateRow`, `deleteRow`, `incrementRowColumn` y la de usuarios) y ya tiene una versión falsa para pruebas (`_comun/fake.js`). Se escribe una versión de esa interfaz sobre MySQL y las Functions corren tal cual. Proceso propio: si se cae, Proplastic no se entera.
2. Dentro del sistema de Proplastic (Laravel/PHP). Descartado: reescribir toda la lógica a PHP y amarrar los dos sistemas en cada despliegue.
3. Appwrite instalado en el VPS. Descartado: necesita Docker y unos 4 GB de RAM solo para él, compitiendo con producción.

## Cómo queda

```
App de escritorio (Electron)
  pantallas empaquetadas (app://ingresos)
        |  HTTPS + token de sesión
        v
https://fng.proplastic.com.mx   (sitio "reverse proxy" de CloudPanel, certificado Let's Encrypt)
        |
        v
127.0.0.1:3220  servicio Node "ingresos-fng" (systemd de usuario, como los puentes de WhatsApp)
        |
        v
MySQL del VPS, base propia "ingresos_fng" con usuario propio (solo esa base)
```

### Base de datos

Misma forma que las tablas de Appwrite, sin prefijo `ing_` (la base ya es propia):

- `bases`, `areas`, `empresas`, `puestos`, `reclutadores`: `id` (varchar 36, PK), `nombre` (único), `alias` (JSON), `activo`.
- `ingresos`: las columnas actuales + `actualizado` (timestamp) para saber qué cambió; únicos e índices iguales a los de `setup.mjs`.
- `sueldos`: `id` (= id del ingreso), `monto`, `tipo`, `actualizado`.
- `perfiles`: igual que hoy.
- `auditoria`: igual que hoy.
- Nuevas, para el acceso: `usuarios` (`id`, `email` único, `nombre`, `hash`, `algoritmo`, `estado`) y `sesiones` (`token_hash` sha256, `usuario_id`, `creada`, `ultimo_uso`, `expira`), `intentos` (para limitar inicios de sesión fallidos).
- Los ids conservan los de Appwrite, así la auditoría y los catálogos siguen apuntando bien.

### La puerta (servicio Node)

- Node 24 (el del VPS), sin framework pesado: `node:http` + `mysql2`. Corre los archivos `.ts` compartidos como hoy (Node quita los tipos solo).
- Rutas:
  - `POST /sesion` (correo + contraseña) devuelve un token; `GET /sesion` (quién soy + perfil); `DELETE /sesion`.
  - `POST /api` con `{ modulo, ... }`: el mismo punto de entrada único de hoy (`appwrite/functions/api`), con `tdb` y `users` sobre MySQL.
  - `GET /filas/:tabla?limite&despues&orden`: lectura con los permisos de hoy (catálogos, ingresos, perfiles: todos; sueldos: admin y capturista; auditoría: solo admin).
  - `GET /cambios?desde=`: ingresos y sueldos modificados desde una hora dada (reemplaza el "en vivo" de Appwrite).
  - `GET /salud`: para revisar que está vivo.
- Reglas de acceso que hoy aplica Appwrite y pasan a la puerta: contraseña de mínimo 12 caracteres (la regla compartida `validarPassword`), sin nombre ni correo dentro, rechazo de contraseñas filtradas (consulta anónima a Have I Been Pwned por prefijo de hash; si no responde, se permite), sesión de hasta 1 año, máximo 3 sesiones por usuario, cambiar o restablecer contraseña y desactivar cierran las sesiones, límite de intentos fallidos por correo e IP (respuesta 429, que la app ya traduce a "Demasiados intentos").
- Contraseñas con argon2id (`@node-rs/argon2`, sin compilar nada en el servidor). Los hashes que vengan de Appwrite se verifican con su algoritmo y se reescriben a argon2id en el siguiente inicio de sesión.
- CORS solo para el origen de la app (`app://ingresos`). Cuerpo máximo 2 MB (el importador manda hasta 600 filas).
- Configuración en un `.env` fuera del repositorio, en el VPS (credenciales de MySQL, puerto).

### La app

- `src/lib/appwrite.ts` se sustituye por un cliente pequeño que imita lo que hoy se usa del SDK (`account`, `tdb.listRows/getRow`, `functions.createExecution`, `client.subscribe`) contra la puerta, para que `auth.ts`, `store.ts`, `api.ts` y las páginas casi no cambien. El token se guarda en el almacenamiento local de la app.
- "En vivo": `subscribe` se vuelve una consulta a `/cambios` cada 15 segundos. Se conserva la recarga completa de cada 2 minutos y al volver a la ventana.
- La CSP cambia `connect-src` a la dirección de la puerta.
- Electron: carga las pantallas empaquetadas desde `app://ingresos` (protocolo propio) en lugar de GitHub Pages. La navegación sigue limitada a ese origen. Las actualizaciones siguen igual (GitHub Releases, solo si la persona acepta). Versión 2.0.0.
- El modo demo y las pruebas actuales se mantienen.

### Migración de datos

- Script `servidor/migrar-desde-appwrite.mjs` con `node-appwrite` (ya está en el proyecto). Lee las tablas `ing_*` y los usuarios que tienen perfil, y escribe en MySQL conservando ids. Se puede repetir sin duplicar (inserta o actualiza). Primero en modo "solo contar", luego de verdad; al final compara conteos tabla por tabla.
- Necesita una API key de Appwrite de solo lectura (usuarios y tablas) en una variable de entorno de la PC donde se corra. Nunca en el repositorio ni en el chat.

### Respaldos

- Volcado diario de la base (`mysqldump`) a `~/respaldos/ingresos-fng/`, guardando 30 días, con un timer de systemd del usuario.

### Cambio (corte)

1. Todo probado en local con MySQL de Laragon.
2. Preparativos que hace el dueño en sus paneles (ver abajo).
3. Se sube la puerta, se crea el esquema y se corre la migración con Appwrite todavía en uso. Se prueba con la app nueva apuntando a la puerta.
4. Día del corte (minutos): segunda pasada de la migración para lo capturado en medio; se publica la app 2.0.0; GitHub Pages pasa a mostrar solo un aviso "Esta versión ya no se usa: Archivo > Buscar actualizaciones", así nadie sigue capturando en Appwrite.

## Lo que hace el dueño (no se puede desde aquí)

- Hostinger (DNS): registro A `fng` -> `2.25.89.210`.
- CloudPanel: sitio nuevo tipo "Reverse Proxy" para `fng.proplastic.com.mx` hacia `http://127.0.0.1:3220`, con certificado Let's Encrypt. La cuenta SSH del VPS no tiene permisos de administrador para hacerlo.
- CloudPanel: base de datos `ingresos_fng` con su usuario. La contraseña la escribe él mismo en el VPS con un comando que se le da (no pasa por el chat).
- Appwrite: crear la API key de solo lectura y ponerla en una variable de entorno.
- GitHub: aprobar la publicación de la app 2.0.0 (entorno `produccion`).

## Riesgos y decisiones tomadas

- **Contraseñas actuales.** Se asume que la API de usuarios de Appwrite entrega el hash y su algoritmo (argon2 por defecto). Si no los entrega, se crean contraseñas temporales y cada quien la cambia al entrar (el flujo ya existe). Decisión del diseñador; se confirma al correr la migración en modo "solo contar".
- **Apps viejas.** Quien no actualice verá el aviso; nadie captura en Appwrite después del corte.
- **Servicio caído.** systemd lo reinicia solo (como los puentes de WhatsApp); `GET /salud` para revisar.
- **Hora.** Fechas como hoy: `fecha_ingreso` a medianoche UTC y `ts` de auditoría en UTC.

## Lo que queda a criterio de quien construye

- Nombres internos de archivos y funciones del servidor, estructura de carpetas bajo `servidor/`.
- Cómo se prueban los adaptadores (contra MySQL local y contra el falso actual).
- Detalles de la pantalla de aviso de GitHub Pages.
