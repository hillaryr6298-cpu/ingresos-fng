# Registro de Ingresos · Grupo FNG

Sistema en línea para capturar los ingresos de personal (altas), consultarlos, importarlos desde Excel y ver gráficas por mes y por reclutador. Sustituye al Excel `INGRESOS_2026_2.xlsx`.

- **Pantallas**: aplicación de una sola página (Vite + Preact + TypeScript) que viaja **dentro** de la app de escritorio (`app://ingresos`). Ya no se publica en internet.
- **Datos y acceso**: servidor propio en el VPS de Proplastic (`servidor/`): API en Node detrás de `https://fng.proplastic.com.mx` y base MySQL `ingresos_fng`. Todas las escrituras pasan por un solo punto de entrada (`POST /api`, lógica en `appwrite/functions/*`) que valida, audita y evita que dos personas se pisen. Ver `servidor/README.md`.
- **App de escritorio**: `desktop/` (Electron). Trae las pantallas adentro y solo sale a internet para hablar con la API; las actualizaciones se instalan únicamente si la persona acepta.
- **Antes (hasta la 1.x)**: Appwrite Cloud. Los datos se pasaron con `servidor/migracion/`.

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
- **Respaldo**: automático cada día en el servidor (30 días, ver `servidor/README.md`). Además, Ingresos → *Descargar Excel* cuando se quiera.
- **Semanas**: ISO 8601 (la semana 1 es la que contiene el primer jueves del año).

## Desarrollo

```bash
npm ci
npm run dev           # sitio en modo desarrollo
npm test              # pruebas del sitio y de la lógica compartida
npm run test:functions
VITE_DEMO=1 npm run dev   # datos ficticios en memoria, sin servidor (solo para ver la interfaz)
cd servidor && npm ci && npm test   # API y base (usa el MySQL local)
```

Para usar las pantallas contra un servidor local: `VITE_API_URL=http://localhost:3220` (ver `.env.example`).

## Publicar

1. **Servidor**: `bash ~/ingresos-fng/servidor/despliegue/instalar.sh` en el VPS (ver `servidor/README.md`).
2. **App de escritorio**: Actions → *App de escritorio (Windows)* → *Run workflow* (o crear una etiqueta `v2.0.1`). Requiere aprobación. Prueba y construye las pantallas, las mete en la app y genera el instalador y `latest.yml` en *Releases*.
3. Instalador **sin firmar**: Windows mostrará «Windows protegió su PC» → *Más información* → *Ejecutar de todas formas*.
4. GitHub Pages ya solo muestra un aviso para quien abra la versión 1.x (flujo *Pruebas y aviso*, también con aprobación).

Ajustes manuales en GitHub (una vez): *Settings → Pages → Source: GitHub Actions*; *Settings → Environments → `produccion` → Required reviewers* = la persona responsable.

## Seguridad

Ver `docs/seguridad.md`. Resumen: sin llaves en el sitio, permisos por rol en el servidor, registro cerrado, contraseñas ≥ 12 con revisión de diccionario, sesión que se mantiene abierta (hasta 1 año; se cierra solo con «Cerrar sesión» o si se desactiva al usuario), auditoría de cada cambio, CSP estricta.
