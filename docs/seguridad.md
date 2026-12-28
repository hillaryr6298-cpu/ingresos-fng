# Autoevaluación de seguridad

Estado al cierre del desarrollo. «Verificado» = comprobado con prueba o inspección en esta rama; «Pendiente en vivo» = requiere ejecutar contra Appwrite real.

| Tema | Estado | Evidencia |
|---|---|---|
| Secretos en el repositorio | Verificado | `git ls-files` solo incluye `.env.example`; `*.xlsx`, `.env*`, llaves ignoradas; datos de ejemplo anonimizados. |
| Llave de Appwrite en el sitio | Verificado | El sitio solo usa el ID de proyecto (público); las escrituras usan la llave dinámica de la Function (`x-appwrite-key`). |
| XSS | Verificado | Sin `innerHTML`/`dangerouslySetInnerHTML`/`eval` en `src`, `shared`, `appwrite/functions`, `desktop`; Preact escapa el texto. CSP estricta en `index.html` (`script-src 'self'`). |
| Modo demo fuera de producción | Verificado | El build de producción no contiene el chunk de demo ni datos ficticios. |
| Permisos por rol (lectura) | Pendiente en vivo | `appwrite/test-permisos.mjs` (matriz con usuarios reales). Ejecutar desde un entorno sin proxy que inyecte la llave. |
| Registro abierto cerrado | Aplicado (`endurecer.mjs`, 14/14) | Pendiente confirmar en vivo que el alta anónima falla. |
| Política de contraseñas por la API directa | Aplicado (`endurecer.mjs`) | Pendiente confirmar en vivo. |
| Escrituras solo por la Function | Pruebas unitarias (58) | Los permisos de tabla no dan escritura a ningún rol. |
| Concurrencia | Pruebas unitarias | Bloqueo optimista atómico por versión; conflicto 409 sin perder lo capturado. |
| Aplicación de escritorio | Verificado | `contextIsolation`, `sandbox`, sin `nodeIntegration`, navegación limitada al origen del sitio, enlaces externos al navegador, actualizaciones solo con aprobación. |
| Dependencias | Revisado | Sitio: 9 moderadas en la cadena de build (no van en el navegador). Escritorio: 1 alta (`tar`) y moderadas solo en `electron-builder`; no se distribuyen. |
| Rotación de llaves | Pendiente (persona responsable) | Revocar la API key y los tokens compartidos durante el desarrollo. |

## Desde la 2.0 (servidor propio, sin Appwrite)

| Tema | Estado | Evidencia |
|---|---|---|
| Contraseña de la base | Fuera del repositorio y del chat | `servidor/.env` (600) lo crea `despliegue/pedir-env.sh`; el respaldo la pasa a mysqldump en un archivo temporal privado. |
| Puerto de MySQL | Cerrado a internet | La API habla por el socket local; el servicio escucha solo en 127.0.0.1:3220 detrás de nginx con HTTPS. |
| Contraseñas | argon2id | `servidor/src/acceso.js`; los hashes argon2 de Appwrite se migran tal cual. Rechazo de contraseñas filtradas (Have I Been Pwned por prefijo) y con datos personales. |
| Sesiones | Token aleatorio de 256 bits; en la base solo su SHA-256 | 1 año, máximo 3 por persona; se cierran al desactivar, restablecer o cambiar la contraseña. Pruebas en `servidor/test/acceso.test.js`. |
| Fuerza bruta | 429 | 10 fallos por correo o 30 por IP en 15 min. |
| Permisos de lectura | Por rol en el servidor | Consulta no lee sueldos ni auditoría; nadie lee usuarios/sesiones por la API (`servidor/test/http.test.js`). |
| Pantallas | Dentro de la app | Origen `app://ingresos`; archivos servidos sin salir de su carpeta (`desktop/test/seguridad.test.js`); CSP `connect-src` solo a la API. |
| Llave de Appwrite para migrar | Solo lectura, 7 días | Revocarla al terminar la migración. |
