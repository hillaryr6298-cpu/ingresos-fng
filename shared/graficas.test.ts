import { describe, it, expect } from 'vitest'
import { filtrar, ingresosPorCampo, ingresosPorMes, ingresosPorReclutador, matrizMesReclutador, type Ingreso } from './graficas'
import { normalizarNombre } from './dominio'
import hoja from '../src/lib/__fixtures__/hoja-ingresos.json'

const slug = (s: unknown) => normalizarNombre(String(s ?? '')).toLowerCase().replace(/\s+/g, '-')
const ingresos: Ingreso[] = (hoja as unknown[][]).slice(1).map((r, i) => ({
  id: `i${i}`, version: 1, anulado: false, nombre: String(r[0]), base_id: slug(r[1]), area_id: slug(r[2]), empresa_id: slug(r[3]),
  puesto_id: slug(r[4]), reclutador_id: slug(r[9]), fecha_ingreso: String(r[5]), tipo_movimiento: null,
}))
// Por fecha (la columna MES del Excel tiene una fila mal escrita: 29-jul-2026 dice AGOSTO → el Excel da 65 y 48)
const MESES_2026 = [43, 39, 33, 48, 39, 51, 66, 47, 40, 38, 34, 14]
const suma = (v: number[]) => v.reduce((a, b) => a + b, 0)

describe('gráficas — totales contra el Excel 2026', () => {
  it('ingresos por mes coinciden con el Excel (suman 492)', () => {
    const m = ingresosPorMes(ingresos, { anio: 2026 })
    expect(m).toEqual(MESES_2026)
    expect(suma(m)).toBe(492)
  })
  it('ingresos por reclutador suman el total y vienen de mayor a menor', () => {
    const r = ingresosPorReclutador(ingresos, { anio: 2026 })
    expect(suma(r.map((x) => x.total))).toBe(492)
    expect(r.map((x) => x.total)).toEqual([...r.map((x) => x.total)].sort((a, b) => b - a))
  })
  it('la matriz mes × reclutador es consistente con los totales', () => {
    const m = matrizMesReclutador(ingresos, { anio: 2026 })
    expect(m.totalesMes).toEqual(MESES_2026)
    expect(m.total).toBe(492)
    expect(suma(m.filas.map((f) => f.total))).toBe(492)
    expect(m.filas.every((f) => suma(f.meses) === f.total)).toBe(true)
  })
})

describe('gráficas — reglas', () => {
  const uno = (o: Partial<Ingreso>): Ingreso => ({ ...ingresos[0], id: 'x', ...o })
  it('un ingreso anulado no cuenta', () => {
    const lista = [uno({ id: 'a' }), uno({ id: 'b', anulado: true })]
    expect(filtrar(lista, { anio: 2026 })).toHaveLength(1)
  })
  it('cambio de año: 2027-01-01 no cuenta en 2026 y sí en 2027', () => {
    const lista = [uno({ fecha_ingreso: '2027-01-01' })]
    expect(ingresosPorMes(lista, { anio: 2026 })[0]).toBe(0)
    expect(ingresosPorMes(lista, { anio: 2027 })[0]).toBe(1)
  })
  it('los filtros por empresa y base reducen el total', () => {
    const todos = suma(ingresosPorMes(ingresos, { anio: 2026 }))
    const tnir = suma(ingresosPorMes(ingresos, { anio: 2026, empresa_id: 'tnir' }))
    const laredo = suma(ingresosPorMes(ingresos, { anio: 2026, base_id: 'laredo' }))
    expect(tnir).toBeGreaterThan(0); expect(tnir).toBeLessThan(todos)
    expect(laredo).toBe(166)
  })
  it('sin datos devuelve doce ceros y listas vacías', () => {
    expect(ingresosPorMes([], { anio: 2026 })).toEqual(new Array(12).fill(0))
    expect(ingresosPorReclutador([], { anio: 2026 })).toEqual([])
  })
})

describe('gráficas — filtro por puesto', () => {
  it('filtrar por puesto_id deja solo ese puesto', () => {
    const puesto = ingresos.find((i) => !i.anulado)!.puesto_id
    const esperado = ingresos.filter((i) => i.puesto_id === puesto && i.fecha_ingreso.startsWith('2026')).length
    const r = filtrar(ingresos, { anio: 2026, puesto_id: puesto })
    expect(r.length).toBe(esperado)
    expect(r.every((i) => i.puesto_id === puesto)).toBe(true)
    expect(r.length).toBeLessThan(filtrar(ingresos, { anio: 2026 }).length)
  })
})

describe('gráficas — ingresos por empresa y por base', () => {
  it('por empresa suma lo mismo que el total y viene de mayor a menor', () => {
    const r = ingresosPorCampo(ingresos, { anio: 2026 }, 'empresa_id')
    expect(r.reduce((a, x) => a + x.total, 0)).toBe(492)
    expect(r.map((x) => x.total)).toEqual([...r.map((x) => x.total)].sort((a, b) => b - a))
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length)
  })
  it('por base respeta el filtro de empresa', () => {
    const emp = ingresosPorCampo(ingresos, { anio: 2026 }, 'empresa_id')[0]
    const r = ingresosPorCampo(ingresos, { anio: 2026, empresa_id: emp.id }, 'base_id')
    expect(r.reduce((a, x) => a + x.total, 0)).toBe(emp.total)
  })
})
