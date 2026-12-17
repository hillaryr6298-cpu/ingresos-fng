import test from 'node:test'
import assert from 'node:assert/strict'
import { conPrefijo } from '../prefijo.js'

const falso = () => {
  const llamadas = []
  return { llamadas, nombre: 'tdb', getRow: async (a) => { llamadas.push(['getRow', a]); return 'fila' }, create: async (a) => { llamadas.push(['create', a]) }, listRows: async (a, extra) => { llamadas.push(['listRows', a, extra]) } }
}

test('añade el prefijo al tableId sin modificar el objeto original', async () => {
  const f = falso(), t = conPrefijo(f, 'ing_')
  const arg = { databaseId: 'fng', tableId: 'ingresos', rowId: 'x' }
  assert.equal(await t.getRow(arg), 'fila')
  assert.deepEqual(f.llamadas[0][1], { databaseId: 'fng', tableId: 'ing_ingresos', rowId: 'x' })
  assert.equal(arg.tableId, 'ingresos')
})
test('las llamadas sin tableId (p. ej. crear la base) pasan intactas', async () => {
  const f = falso(), t = conPrefijo(f, 'ing_')
  await t.create({ databaseId: 'fng', name: 'x' })
  assert.deepEqual(f.llamadas[0][1], { databaseId: 'fng', name: 'x' })
})
test('conserva propiedades no función y argumentos adicionales', async () => {
  const f = falso(), t = conPrefijo(f, 'ing_')
  assert.equal(t.nombre, 'tdb')
  await t.listRows({ tableId: 'sueldos' }, 'extra')
  assert.deepEqual(f.llamadas[0].slice(1), [{ tableId: 'ing_sueldos' }, 'extra'])
})
