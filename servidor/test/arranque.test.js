import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { crearAcceso } from '../src/acceso.js'
import { crearAdmin, sembrarCatalogos } from '../src/arranque.js'
import { crearTdb } from '../src/tdb.js'
import { basePrueba } from './ayuda.js'

let bd
before(async () => { bd = await basePrueba('arranque') })
after(async () => { await bd.cerrar() })
const sinRed = { fetch: async () => ({ ok: false }) }

test('catálogos iniciales con los mismos ids que tenía Appwrite; repetir no duplica', async () => {
  await sembrarCatalogos(bd.pool)
  const r = await sembrarCatalogos(bd.pool)
  assert.equal(r.nuevos, 0)
  const tdb = crearTdb(bd.pool)
  assert.deepEqual((await tdb.getRow({ tableId: 'bases', rowId: 'san-luis' })).alias, ['SLP'])
  assert.equal((await tdb.getRow({ tableId: 'empresas', rowId: 'fng' })).nombre, 'FNG')
  assert.equal((await tdb.getRow({ tableId: 'bases', rowId: 'italika-toluca' })).nombre, 'ITALIKA-TOLUCA')
  assert.equal((await tdb.getRow({ tableId: 'areas', rowId: 'operaciones' })).activo, true)
  const [[{ n }]] = await bd.pool.query('SELECT COUNT(*) n FROM bases')
  assert.equal(Number(n), 17)
})

test('crear el primer administrador: puede entrar y tiene rol admin sin cambio obligatorio', async () => {
  const acc = crearAcceso(bd.pool, sinRed)
  const r = await crearAdmin(bd.pool, acc, { email: ' Jefa@FNG.mx ', nombre: 'Jefa', password: 'Tornillo-Verde-Lunes-77' })
  const p = await crearTdb(bd.pool).getRow({ tableId: 'perfiles', rowId: r.id })
  assert.deepEqual([p.rol, p.activo, p.debe_cambiar, p.email], ['admin', true, false, 'jefa@fng.mx'])
  assert.ok((await acc.iniciarSesion({ email: 'jefa@fng.mx', password: 'Tornillo-Verde-Lunes-77', ip: '1.1.1.1' })).token)
})

test('crear administrador rechaza contraseña corta y correo repetido', async () => {
  const acc = crearAcceso(bd.pool, sinRed)
  await assert.rejects(crearAdmin(bd.pool, acc, { email: 'otra@fng.mx', nombre: 'Otra', password: 'corta' }), { code: 400 })
  await assert.rejects(crearAdmin(bd.pool, acc, { email: 'jefa@fng.mx', nombre: 'Jefa 2', password: 'Tornillo-Verde-Martes-88' }), { code: 409 })
  const [[{ n }]] = await bd.pool.query('SELECT COUNT(*) n FROM perfiles')
  assert.equal(Number(n), 1)
})
