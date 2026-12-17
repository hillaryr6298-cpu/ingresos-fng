import type { Rol, TipoMovimiento } from '../../shared/dominio'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function fmtFecha(iso: string | null | undefined): string {
  if (!iso) return ''
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a.slice(2)}`
}
export const etiquetaMes = (n: number): string => MESES[n - 1] ?? ''
const moneda = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' })
export const fmtMoneda = (n: number): string => moneda.format(n)

/** La fecha de "hoy" según el calendario local, como medianoche UTC (lo que espera `dominio`). */
export function hoyLocal(ahora = new Date()): Date {
  return new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()))
}
export const hoyISO = (ahora = new Date()): string => hoyLocal(ahora).toISOString().slice(0, 10)

export const ETIQUETA_ROL: Record<Rol, string> = { admin: 'Administrador (RH)', capturista: 'Capturista', consulta: 'Consulta' }
export const ETIQUETA_MOVIMIENTO: Record<TipoMovimiento, string> = {
  NUEVA_CREACION: 'Nueva creación', SUSTITUCION: 'Sustitución', REPOSICION: 'Reposición', PROMOCION: 'Promoción',
}
