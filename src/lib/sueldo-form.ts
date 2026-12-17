import type { TipoSueldo } from '../../shared/dominio'

type CampoSueldo = { monto: string; tipo: TipoSueldo }

/**
 * Qué `sueldo` mandar al servidor. `inicial` = lo que mostraba el formulario al abrirse (null en un alta).
 * Si la persona no tocó el sueldo se devuelve `undefined` (el servidor no lo toca): así un sueldo que no
 * alcanzó a cargarse nunca se borra por accidente. Vaciar un monto que existía borra el sueldo (`null`).
 */
export function sueldoAEnviar(inicial: CampoSueldo | null, actual: CampoSueldo, monto: number | null): { monto: number; tipo: TipoSueldo } | null | undefined {
  const hay = actual.monto.trim() !== ''
  if (!inicial) return hay ? { monto: monto ?? NaN, tipo: actual.tipo } : undefined
  if (inicial.monto === actual.monto && inicial.tipo === actual.tipo) return undefined
  return hay ? { monto: monto ?? NaN, tipo: actual.tipo } : inicial.monto.trim() === '' ? undefined : null
}
