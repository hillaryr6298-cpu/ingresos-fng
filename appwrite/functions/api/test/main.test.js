import test from 'node:test'
import assert from 'node:assert/strict'
import { manejar } from '../src/main.js'
import { crearFake } from '../../_comun/fake.js'

const AHORA = new Date('2026-12-17T12:00:00Z')
const montar = (extra = {}) => crearFake({
  perfiles: { adm: { nombre: 'Ana', rol: 'admin', activo: true }, nuevo: { nombre: 'Nuevo', rol: 'admin', activo: true, debe_cambiar: true } },
  bases: {}, ...extra,
})
const llamar = (tdb, uid, cuerpo) => manejar({ tdb, ahora: AHORA, uid, cuerpo })

test('módulo desconocido o ausente → 400', async () => {
  assert.equal((await llamar(montar(), 'adm', { modulo: 'x' })).status, 400)
  assert.equal((await llamar(montar(), 'adm', {})).status, 400)
})
test('sin sesión → 401 antes de enrutar', async () => {
  assert.equal((await llamar(montar(), undefined, { modulo: 'catalogos', catalogo: 'bases', accion: 'crear', nombre: 'X' })).status, 401)
})
test('enruta a catálogos', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'adm', { modulo: 'catalogos', catalogo: 'bases', accion: 'crear', nombre: 'MONTERREY' })
  assert.equal(r.status, 200); assert.equal((await tdb.getRow({ tableId: 'bases', rowId: 'monterrey' })).activo, true)
})
test('enruta a ingresos (crear sin datos → 400 "datos", no error de módulo)', async () => {
  const r = await llamar(montar(), 'adm', { modulo: 'ingresos', accion: 'crear' })
  assert.equal(r.status, 400); assert.match(r.body.mensaje, /datos/i)
})
test('con cambio de contraseña pendiente solo se permite el módulo password', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'nuevo', { modulo: 'catalogos', catalogo: 'bases', accion: 'crear', nombre: 'X' })
  assert.equal(r.status, 403); assert.match(r.body.mensaje, /contraseña/i)
  assert.equal((await llamar(tdb, 'nuevo', { modulo: 'password', actual: 'a' })).status, 400) // llega al módulo
})
