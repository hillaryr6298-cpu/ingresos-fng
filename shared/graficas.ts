import { anioDeFecha, mesDeFecha, type IngresoInput } from './dominio.ts'

export type Ingreso = IngresoInput & { id: string; version: number; anulado: boolean; motivo_anulacion?: string }
export type FiltroGraficas = { anio: number; empresa_id?: string; base_id?: string; area_id?: string; puesto_id?: string }

/** Ingresos que cuentan para las gráficas: del año, con los filtros dados y sin anulados. */
export function filtrar(ings: Ingreso[], f: FiltroGraficas): Ingreso[] {
  return ings.filter((i) =>
    !i.anulado && anioDeFecha(i.fecha_ingreso) === f.anio &&
    (!f.empresa_id || i.empresa_id === f.empresa_id) && (!f.base_id || i.base_id === f.base_id) && (!f.area_id || i.area_id === f.area_id) && (!f.puesto_id || i.puesto_id === f.puesto_id))
}

export function ingresosPorMes(ings: Ingreso[], f: FiltroGraficas): number[] {
  const meses = new Array<number>(12).fill(0)
  for (const i of filtrar(ings, f)) meses[mesDeFecha(i.fecha_ingreso) - 1]++
  return meses
}

export function ingresosPorReclutador(ings: Ingreso[], f: FiltroGraficas): { reclutador_id: string; total: number }[] {
  const m = new Map<string, number>()
  for (const i of filtrar(ings, f)) m.set(i.reclutador_id, (m.get(i.reclutador_id) ?? 0) + 1)
  return [...m].map(([reclutador_id, total]) => ({ reclutador_id, total }))
    .sort((a, b) => b.total - a.total || a.reclutador_id.localeCompare(b.reclutador_id))
}

export function matrizMesReclutador(ings: Ingreso[], f: FiltroGraficas) {
  const porRec = new Map<string, number[]>()
  const totalesMes = new Array<number>(12).fill(0)
  for (const i of filtrar(ings, f)) {
    const meses = porRec.get(i.reclutador_id) ?? new Array<number>(12).fill(0)
    const mes = mesDeFecha(i.fecha_ingreso) - 1
    meses[mes]++; totalesMes[mes]++
    porRec.set(i.reclutador_id, meses)
  }
  const filas = [...porRec].map(([reclutador_id, meses]) => ({ reclutador_id, meses, total: meses.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total || a.reclutador_id.localeCompare(b.reclutador_id))
  return { filas, totalesMes, total: totalesMes.reduce((a, b) => a + b, 0) }
}

/** Ingresos agrupados por empresa, base o área (de mayor a menor). */
export function ingresosPorCampo(ings: Ingreso[], f: FiltroGraficas, campo: 'empresa_id' | 'base_id' | 'area_id'): { id: string; total: number }[] {
  const m = new Map<string, number>()
  for (const i of filtrar(ings, f)) m.set(i[campo], (m.get(i[campo]) ?? 0) + 1)
  return [...m].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total || a.id.localeCompare(b.id))
}
