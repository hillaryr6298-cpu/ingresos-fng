import { describe, it, expect } from 'vitest'
import { claveCatalogo, proponerUnificacion, mapearMovimiento, parsearHoja, construirFilas, destinoDe, type RegistroExcel } from './importacion'
import hoja from '../src/lib/__fixtures__/hoja-ingresos.json'

const por = (ps: ReturnType<typeof proponerUnificacion>, valor: string) => ps.find((p) => claveCatalogo(p.valor) === claveCatalogo(valor))!

describe('claveCatalogo', () => {
  it('ignora mayúsculas, acentos, puntuación y espacios', () => {
    expect(claveCatalogo('  Admón. (Gerente) ')).toBe('ADMON GERENTE')
    expect(claveCatalogo('SLP/CRYO')).toBe('SLP CRYO')
  })
})

describe('proponerUnificacion', () => {
  it('une variantes por ortografía hacia la más frecuente (probable)', () => {
    const ps = proponerUnificacion(['CUATHEMOC', 'CUAUHTEMOC', 'CUAUHTEMOC', 'NAUCALPAL', 'NAUCALPAN', 'NAUCALPAN'], [])
    expect(por(ps, 'CUATHEMOC')).toMatchObject({ estado: 'probable', destino: 'CUAUHTEMOC' })
    expect(por(ps, 'NAUCALPAL')).toMatchObject({ estado: 'probable', destino: 'NAUCALPAN' })
    expect(por(ps, 'CUAUHTEMOC')).toMatchObject({ estado: 'nuevo', ocurrencias: 2 })
  })
  it('un valor del catálogo gana aunque sea el menos frecuente', () => {
    const ps = proponerUnificacion(['CUATHEMOC', 'CUATHEMOC', 'CUAUHTEMOC'], ['CUAUHTEMOC'])
    expect(por(ps, 'CUATHEMOC')).toMatchObject({ estado: 'probable', destino: 'CUAUHTEMOC' })
    expect(por(ps, 'CUAUHTEMOC')).toMatchObject({ estado: 'exacto' })
  })
  it('corrige errores de captura en áreas y nombres', () => {
    const a = proponerUnificacion(['ADMINISTRACION', 'ADMINISTRACION', 'ADMONISTRACION', 'ADMINISTACION'], [])
    expect(por(a, 'ADMONISTRACION').destino).toBe('ADMINISTRACION')
    expect(por(a, 'ADMINISTACION').destino).toBe('ADMINISTRACION')
    const r = proponerUnificacion(['NEFTALI ALTAMIRANO', 'NEFTALI ALTAMIRANO', 'NEFITALI ALTAMIRANO'], [])
    expect(por(r, 'NEFITALI ALTAMIRANO')).toMatchObject({ estado: 'probable', destino: 'NEFTALI ALTAMIRANO' })
  })
  it('marca ambiguos los nombres que podrían ser la misma persona', () => {
    const ps = proponerUnificacion(['CLAUDIA GARCIA', 'CLAUDIA ORTEGA', 'Claudia Garcia Ortega'], [])
    expect(ps.map((p) => p.estado)).toEqual(['ambiguo', 'ambiguo', 'ambiguo'])
    expect(ps.every((p) => p.destino === null)).toBe(true)
  })
  it('no une personas distintas con el mismo nombre de pila', () => {
    const ps = proponerUnificacion(['NEFTALI ALTAMIRANO', 'NEFTALI PEREZ', 'SERGIO ALEXIS', 'SERGIO LOPEZ'], [])
    expect(ps.every((p) => p.estado === 'nuevo' && (p.destino === null || claveCatalogo(p.destino) === claveCatalogo(p.valor)))).toBe(true)
  })
  it('no une valores que solo difieren en números (BASE 1 / BASE 2)', () => {
    const ps = proponerUnificacion(['RECLUTADOR 01', 'RECLUTADOR 02', 'RECLUTADOR 01'], [])
    expect(ps.every((p) => p.estado === 'nuevo' || p.estado === 'exacto')).toBe(true)
  })
  it('no une niveles distintos que solo cambian una letra (MECANICO A / B / C)', () => {
    const ps = proponerUnificacion(['MECANICO A', 'MECANICO B', 'MECANICO C', 'MECANICO B'], [])
    expect(ps.every((p) => p.estado === 'nuevo')).toBe(true)
  })
  it('cuenta ocurrencias por valor', () => {
    expect(por(proponerUnificacion(['A1', 'a1', 'B2'], []), 'A1').ocurrencias).toBe(2)
  })
})

describe('mapearMovimiento', () => {
  it('reposición, con nota', () => { expect(mapearMovimiento('JOSE X REPOSICION')).toEqual({ tipo: 'REPOSICION', nota: 'JOSE X' }) })
  it('abreviaturas REP / SUS', () => {
    expect(mapearMovimiento('REP JUAN DIEGO GAMEZ')).toEqual({ tipo: 'REPOSICION', nota: 'JUAN DIEGO GAMEZ' })
    expect(mapearMovimiento('REY DAVID GUZMAN SUSTITUCIÓN').tipo).toBe('SUSTITUCION')
  })
  it('NC, INC y por crecimiento son nueva creación', () => {
    expect(mapearMovimiento('NC')).toEqual({ tipo: 'NUEVA_CREACION', nota: '' })
    expect(mapearMovimiento('INC')).toEqual({ tipo: 'NUEVA_CREACION', nota: '' })
    expect(mapearMovimiento('LUIS PEREZ POR CRECIMIENTO').tipo).toBe('NUEVA_CREACION')
  })
  it('promoción', () => { expect(mapearMovimiento('PROMOCION DE A A MEC B').tipo).toBe('PROMOCION') })
  it('texto sin palabra clave queda como nota sin tipo', () => {
    expect(mapearMovimiento('NO TUVO REQUISICION')).toEqual({ tipo: null, nota: 'NO TUVO REQUISICION' })
    expect(mapearMovimiento('OMAR')).toEqual({ tipo: null, nota: 'OMAR' })
  })
  it('vacío', () => { expect(mapearMovimiento(null)).toEqual({ tipo: null, nota: '' }); expect(mapearMovimiento('  ')).toEqual({ tipo: null, nota: '' }) })
})

describe('parsearHoja', () => {
  it('importa las 492 filas del Excel (anonimizado) sin errores', () => {
    const r = parsearHoja(hoja as unknown[][])
    expect(r.errores).toEqual([])
    expect(r.registros).toHaveLength(492)
    expect(r.registros[0]).toMatchObject({ fila: 2, base: 'TIJUANA', empresa: 'FNG', fecha: '2026-01-02', sueldo: 14000 })
  })
  it('avisa de la fila cuyo MES no coincide con la fecha (29-jul etiquetada AGOSTO)', () => {
    const w = parsearHoja(hoja as unknown[][]).advertencias.filter((a) => /mes/i.test(a.mensaje))
    expect(w).toHaveLength(1)
  })
  const cab = ['NOMBRE', 'BASE', 'AREA', 'EMPRESA', 'PUESTO', 'FECHA DE INGRESO', 'MES', 'SEMANA', 'SUELDO', 'RECLUTADOR', 'SUS|REP|NC']
  const fila = (o: Record<number, unknown>) => Object.assign(['P', 'LAREDO', 'OPERACIONES', 'TNIR', 'OPERADOR', '2026-03-02', null, null, '$1,000.00', 'R', null], o)
  it('sueldo como fecha o vacío → null con advertencia que cita la fila', () => {
    const r = parsearHoja([cab, fila({ 8: new Date(Date.UTC(2026, 2, 1)) }), fila({ 8: '' })])
    expect(r.registros.map((x) => x.sueldo)).toEqual([null, null])
    expect(r.advertencias.map((a) => a.fila)).toEqual([2, 3])
  })
  it('fecha como Date, serie de Excel y texto dd/mm/aaaa', () => {
    const r = parsearHoja([cab, fila({ 5: new Date(Date.UTC(2026, 0, 5)) }), fila({ 5: 46028 }), fila({ 5: '07/01/2026' })])
    expect(r.registros.map((x) => x.fecha)).toEqual(['2026-01-05', '2026-01-06', '2026-01-07'])
  })
  it('fecha ilegible → error de esa fila; fila sin nombre se ignora', () => {
    const r = parsearHoja([cab, fila({ 5: 'pronto' }), fila({ 0: '' }), fila({})])
    expect(r.errores).toEqual([{ fila: 2, mensaje: expect.stringMatching(/fecha/i) }])
    expect(r.registros).toHaveLength(1)
  })
  it('sin la columna NOMBRE → error general en la fila 1', () => {
    expect(parsearHoja([['FOO'], ['x']]).errores[0].fila).toBe(1)
  })
})

describe('destinoDe y construirFilas', () => {
  const reg = (o: Partial<RegistroExcel> = {}): RegistroExcel => ({
    fila: 2, nombre: 'Ana  Pérez', base: 'cuauhtemoc', area: 'OPERACIONES', empresa: 'FNG', puesto: 'OPERADOR', fecha: '2026-03-02', sueldo: 1500, reclutador: 'Sergio', movimiento: 'REP (BAJA)', ...o,
  })
  const ids = {
    bases: { CUAUHTEMOC: 'b1' }, areas: { OPERACIONES: 'a1' }, empresas: { FNG: 'e1' }, puestos: { OPERADOR: 'p1' }, reclutadores: { SERGIO: 'r1' },
  }
  it('arma las filas con ids, movimiento, nota y tipo de sueldo', () => {
    const [f] = construirFilas([reg()], ids)
    expect(f).toMatchObject({ nombre: 'ANA PÉREZ', base_id: 'b1', area_id: 'a1', empresa_id: 'e1', puesto_id: 'p1', reclutador_id: 'r1',
      fecha_ingreso: '2026-03-02', tipo_movimiento: 'REPOSICION', sueldo: { monto: 1500, tipo: 'DIARIO' } })
    expect(f.nota).toBe('BAJA')
  })
  it('sin sueldo legible deja sueldo en null', () => {
    expect(construirFilas([reg({ sueldo: null })], ids)[0].sueldo).toBeNull()
  })
  it('un valor sin id resuelto lanza error con la fila', () => {
    expect(() => construirFilas([reg({ reclutador: 'Otro' })], ids)).toThrow(/fila 2/i)
  })
  it('destinoDe: ambiguo exige decisión; "OTRA" conserva el valor', () => {
    const p = { valor: 'SERGIO', ocurrencias: 3, destino: null, estado: 'ambiguo' as const }
    expect(() => destinoDe(p, undefined)).toThrow(/decid/i)
    expect(destinoDe(p, 'OTRA')).toBe('SERGIO')
    expect(destinoDe(p, 'SERGIO ALEXIS')).toBe('SERGIO ALEXIS')
    expect(destinoDe({ valor: 'SERGUIO', ocurrencias: 1, destino: 'SERGIO', estado: 'probable' }, undefined)).toBe('SERGIO')
    expect(destinoDe({ valor: 'X', ocurrencias: 1, destino: null, estado: 'nuevo' }, undefined)).toBe('X')
  })
})
