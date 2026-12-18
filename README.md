# Registro de Ingresos · Grupo FNG

Sistema en línea para capturar los ingresos de personal (altas), consultarlos, importarlos desde Excel y ver gráficas por mes y por reclutador. Sustituye al Excel `INGRESOS_2026_2.xlsx`.

- **Sitio**: Aplicación de una sola página (Vite + Preact + TypeScript) publicada en GitHub Pages.
- **Datos y acceso**: Appwrite (proyecto `fng`, tablas con prefijo `ing_`). Todas las escrituras pasan por una sola Function (`ingresos-api`) que valida, audita y evita que dos personas se pisen.
- **App de escritorio**: `desktop/` (Electron). Solo abre el sitio publicado; las actualizaciones se instalan únicamente si la persona acepta.

## Roles

| Rol | Puede |
|---|---|
| **Administrador (RH)** | Todo: capturar, anular, ver sueldos, catálogos, usuarios, importar y auditoría. |
| **Capturista (auxiliar)** | Capturar y corregir ingresos, ver sueldos y gráficas. |
| **Consulta** | Ver ingresos y gráficas, **sin sueldos**. |

Los ingresos no se borran: se **anulan** con motivo y dejan rastro en la Auditoría.

## Operación diaria

- **Capturar**: Ingresos → *Nuevo ingreso*. «Guardar y nuevo» conserva empresa, base, área, reclutador y fecha para capturar en serie.
- **Importar Excel**: Importar → elegir archivo → revisar unificaciones de nombres → *Validar* → *Importar*. Se puede repetir sin duplicar.
- **Respaldo**: Ingresos → *Descargar Excel* (guárdelo periódicamente). Appwrite Free no incluye respaldos automáticos.
- **Semanas**: ISO 8601 (la semana 1 es la que contiene el primer jueves del año).

## Desarrollo

```bash
npm ci
npm run dev           # sitio en modo desarrollo
npm test              # pruebas del sitio y de la lógica compartida
npm run test:functions
VITE_DEMO=1 npm run dev   # datos ficticios en memoria, sin Appwrite (solo para ver la interfaz)
```

Configuración del servidor (una vez, con una API key de Appwrite en la variable `APPWRITE_API_KEY`; **nunca** se guarda en el repositorio):

```bash
APPWRITE_PROJECT=<id> node appwrite/setup.mjs         # tablas y catálogos iniciales
APPWRITE_PROJECT=<id> node appwrite/endurecer.mjs     # políticas de contraseñas, sesiones y registro cerrado
APPWRITE_PROJECT=<id> node appwrite/deploy-functions.mjs
```

## Publicar

1. **Sitio**: al hacer `push` a `main`, el flujo *Publicar sitio* prueba y construye. El paso de publicación queda **esperando su aprobación** (entorno `produccion`).
2. **App de escritorio**: Actions → *App de escritorio (Windows)* → *Run workflow* (o crear una etiqueta `v1.0.1`). También requiere aprobación. Genera el instalador y `latest.yml` en *Releases*.
3. Instalador **sin firmar**: Windows mostrará «Windows protegió su PC» → *Más información* → *Ejecutar de todas formas*.

Ajustes manuales en GitHub (una vez): *Settings → Pages → Source: GitHub Actions*; *Settings → Environments → `produccion` → Required reviewers* = la persona responsable.

## Seguridad

Ver `docs/seguridad.md`. Resumen: sin llaves en el sitio, permisos por rol en el servidor, registro cerrado, contraseñas ≥ 12 con revisión de diccionario, sesión que se mantiene abierta (hasta 1 año; se cierra solo con «Cerrar sesión» o si se desactiva al usuario), auditoría de cada cambio, CSP estricta.
