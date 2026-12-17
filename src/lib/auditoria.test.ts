import { describe, it, expect } from 'vitest'
import { diferencias, resumenAccion } from './auditoria'

describe('diferencias', () => {
  it('lista solo los campos que cambian, con etiqueta legible', () => {
    const d = diferencias('{"nombre":"ANA","version":1,"nota":""}', '{"nombre":"ANA M","version":2,"nota":""}')
    expect(d).toEqual([{ campo: 'Nombre', antes: 'ANA', despues: 'ANA M' }, { campo: 'Versión', antes: '1', despues: '2' }])
  })
  it('en una creación muestra todo como nuevo', () => {
    expect(diferencias(null, '{"nombre":"LUIS"}')).toEqual([{ campo: 'Nombre', antes: '—', despues: 'LUIS' }])
  })
  it('muestra booleanos y listas en español y tolera JSON dañado', () => {
    expect(diferencias('{"activo":true,"alias":["A"]}', '{"activo":false,"alias":["A","B"]}')).toEqual([
      { campo: 'Activo', antes: 'Sí', despues: 'No' }, { campo: 'Alias', antes: 'A', despues: 'A, B' }])
    expect(diferencias('{roto', null)).toEqual([])
  })
})

describe('resumenAccion', () => {
  it('traduce acciones conocidas y deja las desconocidas tal cual', () => {
    expect(resumenAccion('anular')).toBe('Anuló')
    expect(resumenAccion('rara')).toBe('rara')
  })
})
