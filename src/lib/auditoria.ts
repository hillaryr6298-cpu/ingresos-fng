export type Diferencia = { campo: string; antes: string; despues: string }

const CAMPOS: Record<string, string> = {
  nombre: 'Nombre', fecha_ingreso: 'Fecha de ingreso', base_id: 'Base', area_id: 'Área', empresa_id: 'Empresa', puesto_id: 'Puesto',
  reclutador_id: 'Reclutador', tipo_movimiento: 'Movimiento', nota: 'Nota', anulado: 'Anulado', motivo_anulacion: 'Motivo de anulación',
  version: 'Versión', activo: 'Activo', alias: 'Alias', rol: 'Rol', email: 'Correo', debe_cambiar: 'Debe cambiar contraseña',
  monto: 'Sueldo', tipo: 'Tipo de sueldo', sueldo: 'Sueldo',
}
const ACCIONES: Record<string, string> = {
  crear: 'Creó', actualizar: 'Modificó', anular: 'Anuló', restaurar: 'Restauró', renombrar: 'Renombró', activar: 'Activó', desactivar: 'Desactivó',
  agregar_alias: 'Agregó alias', cambiar_rol: 'Cambió el rol', cambiar_email: 'Cambió el correo', reset: 'Restableció la contraseña', importar: 'Importó',
}
export const resumenAccion = (a: string): string => ACCIONES[a] ?? a

function leer(json: string | null): Record<string, unknown> | null {
  if (!json) return null
  try { const v = JSON.parse(json); return v && typeof v === 'object' && !Array.isArray(v) ? v : null } catch { return null }
}
function texto(v: unknown): string {
  if (v === undefined || v === null || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

/** Cambios legibles entre dos fotos JSON de un registro (solo los campos que difieren). */
export function diferencias(antes: string | null, despues: string | null): Diferencia[] {
  const a = leer(antes) ?? {}, d = leer(despues) ?? {}
  return [...new Set([...Object.keys(a), ...Object.keys(d)])]
    .filter((k) => texto(a[k]) !== texto(d[k]))
    .map((k) => ({ campo: CAMPOS[k] ?? k, antes: texto(a[k]), despues: texto(d[k]) }))
}
