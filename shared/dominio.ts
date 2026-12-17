export const ROLES = ['admin', 'capturista', 'consulta'] as const
export type Rol = (typeof ROLES)[number]
export const TIPOS_MOVIMIENTO = ['NUEVA_CREACION', 'SUSTITUCION', 'REPOSICION', 'PROMOCION'] as const
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number]
export type TipoSueldo = 'DIARIO' | 'MENSUAL'

export type IngresoInput = {
  nombre: string
  base_id: string
  area_id: string
  empresa_id: string
  puesto_id: string
  reclutador_id: string
  fecha_ingreso: string // AAAA-MM-DD
  tipo_movimiento: TipoMovimiento | null
  nota?: string
  sueldo?: { monto: number; tipo: TipoSueldo } | null
}
export type ErrorValidacion = { campo: string; mensaje: string }

export const NOMBRE_MES: readonly string[] = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
]

const MS_DIA = 86_400_000
const DIAS_FUTURO_MAX = 7
const UMBRAL_SUELDO_DIARIO = 2000

/** MAYÚSCULAS, sin acentos (Ñ→N) y espacios únicos: para comparar y detectar duplicados. */
export function normalizarNombre(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
}

/** Nombre para mostrar: conserva acentos y Ñ; recorta, colapsa espacios y pasa a mayúsculas. */
export function limpiarNombre(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLocaleUpperCase('es-MX')
}

const reFecha = /^\d{4}-\d{2}-\d{2}$/
const aMs = (f: string) => Date.parse(f + 'T00:00:00Z')
function fechaValida(f: string): boolean {
  if (!reFecha.test(f)) return false
  const ms = aMs(f)
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === f
}

export const mesDeFecha = (fecha: string): number => Number(fecha.slice(5, 7))
export const anioDeFecha = (fecha: string): number => Number(fecha.slice(0, 4))

/** Semana ISO 8601 (1..53). */
export function semanaISO(fecha: string): number {
  const d = new Date(aMs(fecha))
  const dia = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dia) // el jueves de esa semana decide el año ISO
  const inicio = Date.UTC(d.getUTCFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - inicio) / MS_DIA + 1) / 7)
}

export function validarIngreso(i: IngresoInput, hoy: Date): ErrorValidacion[] {
  const err: ErrorValidacion[] = []
  const add = (campo: string, mensaje: string) => err.push({ campo, mensaje })

  if (!i.nombre || !normalizarNombre(i.nombre)) add('nombre', 'El nombre es obligatorio.')
  else if (i.nombre.length > 150) add('nombre', 'El nombre es demasiado largo.')
  for (const [campo, mensaje] of [
    ['base_id', 'La base es obligatoria.'], ['area_id', 'El área es obligatoria.'], ['empresa_id', 'La empresa es obligatoria.'],
    ['puesto_id', 'El puesto es obligatorio.'], ['reclutador_id', 'El reclutador es obligatorio.'],
  ] as const) if (!i[campo]) add(campo, mensaje)

  if (!fechaValida(i.fecha_ingreso ?? '')) add('fecha_ingreso', 'Fecha no válida (use AAAA-MM-DD).')
  else {
    const hoyMs = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate())
    if (aMs(i.fecha_ingreso) > hoyMs + DIAS_FUTURO_MAX * MS_DIA) add('fecha_ingreso', 'La fecha está demasiado en el futuro.')
  }
  if (i.tipo_movimiento !== null && i.tipo_movimiento !== undefined && !TIPOS_MOVIMIENTO.includes(i.tipo_movimiento))
    add('tipo_movimiento', 'Tipo de movimiento no válido.')
  if ((i.nota ?? '').length > 300) add('nota', 'La nota no puede pasar de 300 caracteres.')
  if (i.sueldo && !(Number.isFinite(i.sueldo.monto) && i.sueldo.monto > 0)) add('sueldo', 'El sueldo debe ser mayor que cero.')
  if (i.sueldo && i.sueldo.tipo !== 'DIARIO' && i.sueldo.tipo !== 'MENSUAL') add('sueldo', 'Tipo de sueldo no válido.')
  return err
}

/** '$14,000.00' → 14000; fecha, vacío o texto no numérico → null. */
export function parseSueldo(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const t = v.replace(/[$,\s]/g, '')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export const inferirTipoSueldo = (monto: number): TipoSueldo => (monto < UMBRAL_SUELDO_DIARIO ? 'DIARIO' : 'MENSUAL')

/** Appwrite solo admite etiquetas alfanuméricas; nuestros roles ya lo son. */
export const etiquetaDeRol = (r: Rol): string => r.replace(/[^a-zA-Z0-9]/g, '')
export const puedeEditar = (r: Rol): boolean => r === 'admin' || r === 'capturista'
export const puedeVerSueldos = (r: Rol): boolean => r === 'admin' || r === 'capturista'

/** Mensaje de error, o null si la contraseña es aceptable. */
export function validarPassword(p: string): string | null {
  if (typeof p !== 'string' || p.length < 12) return 'La contraseña debe tener al menos 12 caracteres.'
  if (p.length > 128) return 'La contraseña es demasiado larga.'
  if (new Set(p).size < 5) return 'La contraseña es demasiado simple.'
  return null
}
