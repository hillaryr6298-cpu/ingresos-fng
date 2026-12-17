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
