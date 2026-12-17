import { anioDeFecha, limpiarNombre, mesDeFecha, normalizarNombre, semanaISO } from '../../../shared/dominio.ts'

export const aFechaApp = (f) => (f ? `${f}T00:00:00.000+00:00` : null)

/** Dominio → columnas de la tabla `ingresos` (el sueldo va en otra tabla). */
export function aFila(d, { version, creadoPor, previa = null }) {
  return {
    nombre: limpiarNombre(d.nombre), nombre_norm: normalizarNombre(d.nombre),
    base_id: d.base_id, area_id: d.area_id, empresa_id: d.empresa_id, puesto_id: d.puesto_id, reclutador_id: d.reclutador_id,
    fecha_ingreso: aFechaApp(d.fecha_ingreso), anio: anioDeFecha(d.fecha_ingreso), mes: mesDeFecha(d.fecha_ingreso), semana: semanaISO(d.fecha_ingreso),
    tipo_movimiento: d.tipo_movimiento ?? null, nota: (d.nota ?? '').trim(),
    anulado: previa?.anulado ?? false, motivo_anulacion: previa?.motivo_anulacion ?? '',
    version, creado_por: previa?.creado_por ?? creadoPor,
  }
}

/** Fila → dominio. */
export function filaADominio(f) {
  return {
    nombre: f.nombre, base_id: f.base_id, area_id: f.area_id, empresa_id: f.empresa_id, puesto_id: f.puesto_id, reclutador_id: f.reclutador_id,
    fecha_ingreso: String(f.fecha_ingreso).slice(0, 10), tipo_movimiento: f.tipo_movimiento ?? null, nota: f.nota ?? '',
  }
}

export const salida = (f, sueldo = null) => ({
  id: f.$id, version: f.version, anulado: !!f.anulado, motivo_anulacion: f.motivo_anulacion ?? '', ...filaADominio(f), ...(sueldo ? { sueldo } : {}),
})
