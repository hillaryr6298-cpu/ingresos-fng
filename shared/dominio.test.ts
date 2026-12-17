import { describe, it, expect } from 'vitest'
import {
  normalizarNombre, limpiarNombre, semanaISO, mesDeFecha, anioDeFecha, validarIngreso, parseSueldo,
  inferirTipoSueldo, etiquetaDeRol, puedeEditar, puedeVerSueldos, validarPassword, NOMBRE_MES,
  type IngresoInput,
} from './dominio'

const HOY = new Date('2026-12-17T12:00:00Z')
const base = (o: Partial<IngresoInput> = {}): IngresoInput => ({
  nombre: 'PERSONA PRUEBA UNO', base_id: 'laredo', area_id: 'operaciones', empresa_id: 'tnir', puesto_id: 'operador',
  reclutador_id: 'r1', fecha_ingreso: '2026-12-10', tipo_movimiento: null, ...o,
})
const campos = (i: IngresoInput) => validarIngreso(i, HOY).map((e) => e.campo)

describe('nombres', () => {
  it('normalizarNombre quita acentos y Ñ y colapsa espacios', () => {
    expect(normalizarNombre('  José  Muñoz ')).toBe('JOSE MUNOZ')
  })
  it('limpiarNombre conserva acentos y Ñ', () => {
    expect(limpiarNombre('  José  muñoz ')).toBe('JOSÉ MUÑOZ')
  })
})

describe('fechas', () => {
  it('semanaISO coincide con las semanas del Excel de 2026', () => {
    expect(semanaISO('2026-01-02')).toBe(1)
    expect(semanaISO('2026-01-05')).toBe(2)
    expect(semanaISO('2026-12-15')).toBe(51)
  })
  it('cambio de año: 2026-12-31 y 2027-01-01 son semana ISO 53', () => {
    expect(semanaISO('2026-12-31')).toBe(53)
    expect(semanaISO('2027-01-01')).toBe(53)
  })
  it('mes y año salen de la fecha', () => {
    expect(mesDeFecha('2026-07-09')).toBe(7)
    expect(anioDeFecha('2027-01-01')).toBe(2027)
    expect(NOMBRE_MES[6]).toBe('JULIO')
  })
})

describe('sueldo', () => {
  it('parseSueldo entiende texto con $ y comas', () => {
    expect(parseSueldo('$14,000.00')).toBe(14000)
    expect(parseSueldo('755.78')).toBe(755.78)
    expect(parseSueldo(19000)).toBe(19000)
  })
  it('parseSueldo devuelve null para fecha, vacío o basura', () => {
    expect(parseSueldo(new Date())).toBeNull()
    expect(parseSueldo('')).toBeNull()
    expect(parseSueldo('abc')).toBeNull()
    expect(parseSueldo(NaN)).toBeNull()
  })
  it('inferirTipoSueldo: menor de 2000 es diario', () => {
    expect(inferirTipoSueldo(755.78)).toBe('DIARIO')
    expect(inferirTipoSueldo(14000)).toBe('MENSUAL')
    expect(inferirTipoSueldo(2000)).toBe('MENSUAL')
  })
})

describe('validarIngreso', () => {
  it('acepta un ingreso válido', () => { expect(validarIngreso(base(), HOY)).toEqual([]) })
  it('nombre vacío', () => { expect(campos(base({ nombre: '   ' }))).toContain('nombre') })
  it('referencias de catálogo vacías', () => {
    const c = campos(base({ base_id: '', area_id: '', empresa_id: '', puesto_id: '', reclutador_id: '' }))
    expect(c).toEqual(expect.arrayContaining(['base_id', 'area_id', 'empresa_id', 'puesto_id', 'reclutador_id']))
  })
  it('fecha con formato inválido o inexistente', () => {
    expect(campos(base({ fecha_ingreso: '31/12/2026' }))).toContain('fecha_ingreso')
    expect(campos(base({ fecha_ingreso: '2026-02-30' }))).toContain('fecha_ingreso')
  })
  it('fecha a 8 días en el futuro es inválida; a 7 días es válida', () => {
    expect(campos(base({ fecha_ingreso: '2026-12-25' }))).toContain('fecha_ingreso')
    expect(campos(base({ fecha_ingreso: '2026-12-24' }))).not.toContain('fecha_ingreso')
  })
  it('sueldo debe ser mayor que 0', () => {
    expect(campos(base({ sueldo: { monto: 0, tipo: 'MENSUAL' } }))).toContain('sueldo')
    expect(campos(base({ sueldo: { monto: 14000, tipo: 'MENSUAL' } }))).not.toContain('sueldo')
  })
  it('nota de más de 300 caracteres', () => { expect(campos(base({ nota: 'x'.repeat(301) }))).toContain('nota') })
  it('tipo de movimiento fuera del catálogo', () => {
    expect(campos(base({ tipo_movimiento: 'OTRO' as any }))).toContain('tipo_movimiento')
  })
})

describe('roles y contraseña', () => {
  it('permisos por rol', () => {
    expect(puedeVerSueldos('consulta')).toBe(false)
    expect(puedeVerSueldos('capturista')).toBe(true)
    expect(puedeEditar('consulta')).toBe(false)
    expect(puedeEditar('admin')).toBe(true)
  })
  it('etiqueta de rol alfanumérica', () => { expect(etiquetaDeRol('admin')).toBe('admin') })
  it('validarPassword exige 12 caracteres y variedad', () => {
    expect(validarPassword('corta')).not.toBeNull()
    expect(validarPassword('aaaaaaaaaaaaaa')).not.toBeNull()
    expect(validarPassword('doce-caracteres')).toBeNull()
    expect(validarPassword('a'.repeat(129))).not.toBeNull()
  })
})
