import { describe, it, expect } from 'vitest'
import { sueldoAEnviar } from './sueldo-form'

const ini = { monto: '15000', tipo: 'MENSUAL' as const }
describe('sueldoAEnviar', () => {
  it('en un alta sin monto no envía sueldo', () => expect(sueldoAEnviar(null, { monto: '', tipo: 'MENSUAL' }, null)).toBeUndefined())
  it('en un alta con monto lo envía', () => expect(sueldoAEnviar(null, { monto: '900', tipo: 'DIARIO' }, 900)).toEqual({ monto: 900, tipo: 'DIARIO' }))
  it('al editar sin tocar el sueldo NO lo envía (no borra ni reescribe)', () => expect(sueldoAEnviar(ini, { monto: '15000', tipo: 'MENSUAL' }, 15000)).toBeUndefined())
  it('al editar sin sueldo cargado (monto vacío desde el inicio) tampoco lo borra', () =>
    expect(sueldoAEnviar({ monto: '', tipo: 'MENSUAL' }, { monto: '', tipo: 'MENSUAL' }, null)).toBeUndefined())
  it('al vaciar un monto que existía, lo borra (null)', () => expect(sueldoAEnviar(ini, { monto: '', tipo: 'MENSUAL' }, null)).toBeNull())
  it('al cambiar monto o tipo lo envía', () => {
    expect(sueldoAEnviar(ini, { monto: '16000', tipo: 'MENSUAL' }, 16000)).toEqual({ monto: 16000, tipo: 'MENSUAL' })
    expect(sueldoAEnviar(ini, { monto: '15000', tipo: 'DIARIO' }, 15000)).toEqual({ monto: 15000, tipo: 'DIARIO' })
  })
})
