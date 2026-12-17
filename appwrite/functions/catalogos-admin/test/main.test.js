import test from 'node:test'
import assert from 'node:assert/strict'
import { manejar } from '../src/main.js'
import { crearFake } from '../../_comun/fake.js'

const AHORA = new Date('2026-12-17T12:00:00Z')
const montar = () => crearFake({
  perfiles: { adm: { nombre: 'Ana', rol: 'admin', activo: true }, cap: { nombre: 'Aux', rol: 'capturista', activo: true } },
  bases: { 'san-luis': { nombre: 'SAN LUIS', alias: ['SLP'], activo: true } },
})
const llamar = (tdb, uid, cuerpo) => manejar({ tdb, ahora: AHORA, uid, cuerpo })

test('solo admin: capturista → 403', async () => {
  assert.equal((await llamar(montar(), 'cap', { catalogo: 'bases', accion: 'crear', nombre: 'X' })).status, 403)
})
test('catálogo desconocido o acción desconocida → 400', async () => {
  assert.equal((await llamar(montar(), 'adm', { catalogo: 'otros', accion: 'crear', nombre: 'X' })).status, 400)
  assert.equal((await llamar(montar(), 'adm', { catalogo: 'bases', accion: 'volar' })).status, 400)
})
test('crear: nombre en mayúsculas, id con slug, activo, alias vacío y auditoría', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'crear', nombre: '  Monterréy  Norte ' })
  assert.equal(r.status, 200); assert.equal(r.body.id, 'monterrey-norte')
  const f = await tdb.getRow({ tableId: 'bases', rowId: 'monterrey-norte' })
  assert.deepEqual([f.nombre, f.activo, f.alias], ['MONTERRÉY NORTE', true, []])
  assert.equal((await tdb.listRows({ tableId: 'auditoria' })).rows[0].entidad, 'bases')
})
test('repetido con otra grafía, o igual a un alias existente → 409', async () => {
  const tdb = montar()
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'crear', nombre: 'san  luis' })).status, 409)
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'crear', nombre: 'slp' })).status, 409)
})
test('nombre vacío o de más de 80 caracteres → 400', async () => {
  assert.equal((await llamar(montar(), 'adm', { catalogo: 'bases', accion: 'crear', nombre: '  ' })).status, 400)
  assert.equal((await llamar(montar(), 'adm', { catalogo: 'bases', accion: 'crear', nombre: 'x'.repeat(81) })).status, 400)
})
test('renombrar valida que no choque con otro', async () => {
  const tdb = montar()
  await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'crear', nombre: 'TEX' })
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'renombrar', id: 'tex', nombre: 'san luis' })).status, 409)
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'renombrar', id: 'tex', nombre: 'TEXAS' })).status, 200)
  assert.equal((await tdb.getRow({ tableId: 'bases', rowId: 'tex' })).nombre, 'TEXAS')
})
test('activar y desactivar; id inexistente → 404', async () => {
  const tdb = montar()
  await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'desactivar', id: 'san-luis' })
  assert.equal((await tdb.getRow({ tableId: 'bases', rowId: 'san-luis' })).activo, false)
  await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'activar', id: 'san-luis' })
  assert.equal((await tdb.getRow({ tableId: 'bases', rowId: 'san-luis' })).activo, true)
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'activar', id: 'nada' })).status, 404)
})
test('agregar alias: se guarda en mayúsculas y no puede pertenecer a otro registro', async () => {
  const tdb = montar()
  await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'crear', nombre: 'TEX' })
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'agregar_alias', id: 'tex', alias: 'texas ' })).status, 200)
  assert.deepEqual((await tdb.getRow({ tableId: 'bases', rowId: 'tex' })).alias, ['TEXAS'])
  assert.equal((await llamar(tdb, 'adm', { catalogo: 'bases', accion: 'agregar_alias', id: 'tex', alias: 'slp' })).status, 409)
})
