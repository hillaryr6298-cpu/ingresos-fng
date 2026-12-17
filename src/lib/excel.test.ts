import { describe, it, expect } from 'vitest'
import { exportarIngresos, exportarMatriz, leerLibro, type ExportFila } from './excel'
import { parsearHoja } from '../../shared/importacion'

const filas: ExportFila[] = [
  { nombre: 'JOSÉ MUÑOZ IBÁÑEZ', base: 'LAREDO', area: 'OPERACIONES', empresa: 'TNIR', puesto: 'OPERADOR DE CARRETERA', fecha_ingreso: '2026-01-06',
    mes: 1, semana: 2, reclutador: 'ELENA RODRIGUEZ', tipo_movimiento: 'REPOSICION', nota: 'JUAN PEREZ', sueldo: { monto: 755.78, tipo: 'DIARIO' }, anulado: false },
  { nombre: 'PERSONA DOS', base: 'TIJUANA', area: 'ADMINISTRACION', empresa: 'FNG', puesto: 'AUXILIAR ADMINISTRATIVO', fecha_ingreso: '2026-12-31',
    mes: 12, semana: 53, reclutador: 'HILLARY V', tipo_movimiento: null, nota: '', sueldo: { monto: 14000, tipo: 'MENSUAL' }, anulado: false },
  { nombre: 'PERSONA ANULADA', base: 'TEX', area: 'OPERACIONES', empresa: 'FNG', puesto: 'LAVADOR', fecha_ingreso: '2026-05-05',
    mes: 5, semana: 19, reclutador: 'ELENA RODRIGUEZ', tipo_movimiento: null, nota: '', sueldo: null, anulado: true },
]

describe('excel — ida y vuelta', () => {
  it('exportar y volver a leer conserva nombres con Ñ y acentos, fechas, sueldo y movimiento', async () => {
    const libro = await leerLibro(await exportarIngresos(filas, { sueldos: true }))
    const r = parsearHoja(libro[0].filas)
    expect(r.errores).toEqual([])
    expect(r.registros.map((x) => [x.nombre, x.fecha, x.sueldo, x.base, x.reclutador])).toEqual([
      ['JOSÉ MUÑOZ IBÁÑEZ', '2026-01-06', 755.78, 'LAREDO', 'ELENA RODRIGUEZ'],
      ['PERSONA DOS', '2026-12-31', 14000, 'TIJUANA', 'HILLARY V'],
    ]) // el anulado no se exporta en la hoja principal
    expect(r.registros[0].movimiento).toMatch(/REPOSICION/)
  })
  it('sin permiso de sueldos la columna sale vacía', async () => {
    const libro = await leerLibro(await exportarIngresos(filas, { sueldos: false }))
    const r = parsearHoja(libro[0].filas)
    expect(r.registros.every((x) => x.sueldo === null)).toBe(true)
  })
  it('exportarMatriz escribe una fila por reclutador con sus 12 meses y el total', async () => {
    const libro = await leerLibro(await exportarMatriz({
      filas: [{ nombre: 'ELENA', meses: [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0], total: 3 }], totalesMes: [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0], total: 3,
    }))
    const f = libro[0].filas
    expect(f[0]).toEqual(['RECLUTADOR', 'ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC', 'TOTAL'])
    expect(f[1]).toEqual(['ELENA', 1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3])
    expect(f[2][0]).toBe('TOTAL'); expect(f[2][13]).toBe(3)
  })
})
