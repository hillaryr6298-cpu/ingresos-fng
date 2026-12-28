import test from 'node:test'
import assert from 'node:assert/strict'
import { ID, Query, leerConsultas } from '../consultas.js'

test('ID.unique: 20 caracteres hex y distintos', () => {
  const a = ID.unique(), b = ID.unique()
  assert.match(a, /^[0-9a-f]{20}$/)
  assert.notEqual(a, b)
})

test('Query produce el JSON que entendía Appwrite', () => {
  assert.deepEqual(JSON.parse(Query.equal('nombre_norm', ['A', 'B'])), { method: 'equal', attribute: 'nombre_norm', values: ['A', 'B'] })
  assert.deepEqual(JSON.parse(Query.equal('x', 'uno')).values, ['uno'])
  assert.deepEqual(JSON.parse(Query.limit(100)), { method: 'limit', values: [100] })
})

test('leerConsultas separa filtros, límite, cursor y orden', () => {
  const r = leerConsultas([Query.equal('rol', ['admin']), Query.startsWith('nombre', 'JO'), Query.limit(50), Query.cursorAfter('abc'), Query.orderDesc('ts')])
  assert.deepEqual(r.filtros, [{ metodo: 'equal', columna: 'rol', valores: ['admin'] }, { metodo: 'startsWith', columna: 'nombre', valores: ['JO'] }])
  assert.equal(r.limite, 50); assert.equal(r.despues, 'abc'); assert.deepEqual(r.orden, { columna: 'ts', desc: true })
})

test('leerConsultas: límite por defecto 25 y tope 5000', () => {
  assert.equal(leerConsultas([]).limite, 25)
  assert.equal(leerConsultas([Query.limit(999999)]).limite, 5000)
})

test('leerConsultas rechaza lo que no entiende con código 400', () => {
  assert.throws(() => leerConsultas(['{"method":"search","attribute":"x","values":["y"]}']), { code: 400 })
  assert.throws(() => leerConsultas(['no es json']), { code: 400 })
})
