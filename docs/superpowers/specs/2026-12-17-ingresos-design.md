# Registro de Ingresos FNG — Diseño

Fecha: 2026-12-17 · Estado: aprobado por la persona usuaria (2026-12-17), con la ampliación de escritorio

## Intención
RH de FNG lleva hoy los ingresos de personal en un Excel (`INGRESOS_2026_2.xlsx`, hoja "BASE DE DATOS": 492 ingresos, 2-ene a 15-dic de 2026). Quiere **dejar de llenar Excel**: capturar en línea (ella y su auxiliar) y **ver gráficas del resultado mensual y por reclutador**. Éxito = capturar un ingreso nuevo en menos de 30 s, que las gráficas siempre coincidan con la tabla y que nadie vuelva a escribir "CUATHEMOC".

## Metas / no metas / anti-metas
- **Metas:** captura en línea multiusuario; gráficas de **conteo** de ingresos por mes y por reclutador; catálogos limpios; importar las 492 filas existentes; exportar a Excel; auditoría; seguridad para datos de RH.
- **No metas:** seguimiento del proceso de contratación (es el sistema anterior, `fng-operadores`); metas/cuotas por reclutador; nómina; sueldos en gráficas.
- **Anti-metas:** gráficas que no cuadran con la tabla; variantes de ortografía que reaparecen; perder historia al "borrar".

## Restricciones
Hosting gratis: GitHub Pages (sitio estático) + Appwrite Cloud plan Free (máx. 2 Functions por proyecto, sin respaldos automáticos). Repo público (requisito de Pages gratis) → sin secretos ni datos reales en el repo. UI en español (México). Mismo lenguaje visual sobrio del sistema anterior.

## Enfoques considerados
1. **Pages + Appwrite, como el sistema anterior — ELEGIDO** (la persona usuaria lo eligió): gratis, ya conocido, reaprovecha login/roles/auditoría/importar/exportar.
2. Pages + Supabase: SQL potente, pero proyecto nuevo de aprender y el plan gratis se pausa a los 7 días sin uso.
3. Herramienta hecha (Airtable/Sheets): rápido, pero sin control fino de acceso ni auditoría completa.

## Datos (hechos del Excel que mandan el diseño)
- Columnas: nombre, base, área, empresa, puesto, fecha de ingreso, mes, semana, sueldo, reclutador, SUS|REP|NC.
- **Mes y semana se derivan de la fecha** (coinciden con el Excel en 491/492 filas; la semana es **ISO**: 5-ene = SEM 02, 15-dic = SEM 51). No se capturan.
- Desorden a corregir: 28 escrituras de reclutador (≈18 personas), 23 bases con variantes (CUATHEMOC/CUAUHTEMOC, NAUCALPAL/NAUCALPAN, SLP/SAN LUIS…), errores en área, **sueldo como texto** y mezclando **diario y mensual** (272 filas < $2,000, en TNIR/FNG/TERRENAL), SUS|REP|NC usado como texto libre en 66 filas.
- Empresas: FNG, TNIR, TERRENAL, PLAGECO. Áreas: ADMINISTRACION, OPERACIONES. 75 puestos distintos.

## Modelo
- **Catálogos** (editables por RH): `bases`, `areas`, `empresas`, `puestos`, `reclutadores` (personas que reclutan; **no necesitan usuario del sistema**). Cada reclutador/base/puesto guarda **alias** (variantes del Excel) para importar sin errores.
- **`ingresos`**: nombre (visible conserva acentos y Ñ; `nombre_norm` sin acentos para detectar duplicados), base, área, empresa, puesto, reclutador (referencias a catálogos), fecha de ingreso, `tipo_movimiento` (NUEVA_CREACION · SUSTITUCION · REPOSICION · PROMOCION · vacío) y `nota` (p. ej. a quién sustituye), `anulado` + motivo (**nunca se borra**), `version`.
- **`sueldos`** (tabla aparte, 1 fila por ingreso): monto numérico + tipo (DIARIO · MENSUAL). Va separada porque los permisos de Appwrite son por tabla, no por columna: así el rol de solo lectura **no ve sueldos**.
- **`auditoria`**: inmutable; quién, cuándo, antes/después.
- Mes, semana y año **se calculan** en cliente y en servidor; el año permite seguir usando el sistema en 2027.

## Roles (solo el Administrador crea usuarios)
| Rol | Ingresos | Sueldos | Catálogos | Usuarios/Auditoría/Importar |
|---|---|---|---|---|
| Administrador (RH) | todo | ve/edita | edita | sí |
| Capturista (auxiliar) | captura y edita | ve/edita | solo lee | no |
| Consulta | lee | **no ve** | lee | no |

## Pantallas
- **Ingresos:** tabla estilo Excel con filtros (año, mes, empresa, base, área, reclutador, búsqueda), alta rápida (formulario corto, listas desplegables, fecha con "hoy"), edición en línea, "anular" con motivo. Cambios en vivo entre usuarios; aviso de conflicto si dos editan lo mismo.
- **Gráficas:** (1) ingresos por mes (barras, 12 meses), (2) ingresos por reclutador (barras ordenadas), (3) tabla mes × reclutador con totales, (4) por empresa/base como resumen; filtros año/empresa/base/área; **siempre con la tabla de datos debajo** y descarga a Excel. Dibujadas con SVG propio (sin librerías, accesibles, imprimibles).
- **Catálogos**, **Importar** (con revisión), **Usuarios**, **Auditoría**.

## Importación de las 492 filas
Antes de guardar, pantalla de revisión: propone unificaciones (reclutadores, bases, áreas, puestos) y marca lo **ambiguo** para que RH decida (p. ej. "CLAUDIA GARCIA" vs "CLAUDIA ORTEGA" vs "Claudia Garcia Ortega"). SUS|REP|NC se mapea a tipo + nota; sueldos < $2,000 se proponen como DIARIO. Todo o nada, con auditoría.

## Reglas / validaciones (servidor y UI)
Nombre y fecha obligatorios; fecha no más de 7 días en el futuro; mismo nombre + misma fecha = bloqueado como duplicado (misma persona en otra fecha = permitido, es reingreso); referencias solo a catálogos activos; sueldo > 0.

## Arquitectura y seguridad (reaprovecha lo aprendido en el sistema anterior)
SPA Vite + TypeScript + Preact en GitHub Pages; Appwrite (Auth, TablesDB, Realtime). **El navegador solo lee**; toda escritura pasa por **una sola Function `api`** que valida rol/propiedad, aplica control de versión atómico (`incrementRowColumn` con máximo) y escribe auditoría. Desde el día 1: auto-registro cerrado, contraseña ≥ 12 + diccionario/filtradas, sesión 12 h / 3 por usuario, usuarios solo por el Administrador con cambio obligatorio (impuesto en servidor), etiquetas de rol alfanuméricas, CSP estricta, sin secretos en el repo, dependencias sin vulnerabilidades conocidas (SheetJS ≥ 0.20 si se usa Excel).

## Aplicación de escritorio (Electron) — ampliación pedida por la persona usuaria
**Objetivo:** que RH abra el sistema como una aplicación de Windows, simple y bonita, con el logo de Grupo FNG como ícono, y que **tú decidas cuándo se actualiza**.
- **Cáscara delgada:** Electron abre una ventana con el sitio publicado (la misma dirección de Pages). Así Appwrite sigue aceptando el origen web ya registrado (un `file://` sería rechazado) y la interfaz no se duplica. Configurable en `desktop/config.json`.
- **Seguridad de la cáscara:** `contextIsolation` activo, sin `nodeIntegration`, `sandbox`, navegación limitada al origen de FNG (todo lo demás abre en el navegador), una sola ventana/instancia, sin menús técnicos (solo Archivo → Buscar actualizaciones / Salir). Si no hay internet muestra una pantalla amable con "Reintentar".
- **Ícono:** del logo enviado (500×500) se usa el **emblema circular** como ícono de la app (el texto no se lee a 32 px); el logo completo va en el login y la cabecera. Se generan `icon.ico` (16–256 px) y `icon.png` (512). Si existe una versión de mayor resolución, se reemplaza.
- **Actualizaciones, dos niveles, ambos bajo tu control:**
  1. **La interfaz web** cambia solo cuando **tú apruebas el despliegue** (el flujo de publicación exige tu aprobación manual en GitHub antes de publicar).
  2. **La cáscara** (Electron) se actualiza con `electron-updater` desde **GitHub Releases**: la app **avisa** ("Hay una versión nueva") y solo descarga e instala cuando la persona pulsa **Actualizar ahora** (nada automático); también "Buscar actualizaciones" en el menú. Las versiones nuevas las publicas tú con un flujo que requiere tu aprobación.
- **Instalador:** un solo clic, **por usuario (sin permisos de administrador)**, acceso directo en escritorio. Se construye en GitHub Actions (`windows-latest`), no aquí.
- **Límites declarados:** el instalador **no estará firmado** (Windows mostrará "Windows protegió tu PC": Más información → Ejecutar de todas formas; firmarlo cuesta un certificado de pago). **Solo Windows** al inicio (la actualización automática en macOS exige firma de Apple); avísame si usan Mac. En esta máquina no puedo probar el instalador de Windows; se verifica el empaquetado y la app en Linux y el flujo de instalación lo confirma la primera versión publicada.

## Pruebas
Unitarias de dominio (semana ISO, normalización, alias, agregaciones de gráficas contra los totales del Excel: p. ej. ENERO = 43, JULIO = 65); Functions con Appwrite simulado; permisos y carreras contra Appwrite real; E2E (login, captura, conflicto, roles, **móvil**); auditoría de seguridad antes de publicar.

## Decisiones tomadas por el diseñador (corregibles)
Proyecto de Appwrite **nuevo** y repo nuevo (limpio, cuota propia de Functions); catálogos con alias; tipo de sueldo diario/mensual inferido por umbral $2,000; semana ISO; SVG propio para gráficas; un ingreso anulado no cuenta en gráficas pero queda en auditoría.

## Pendiente / del constructor
- Dirección final del sitio (se conoce al crear el repositorio nuevo y activar Pages).
Mapeo exacto de los 66 textos de SUS|REP|NC; lista final de unificaciones (la confirma RH en la importación); diseño visual fino (sobrio, igual al sistema anterior).
