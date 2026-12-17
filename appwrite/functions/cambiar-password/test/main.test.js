import test from 'node:test'
import assert from 'node:assert/strict'
import { manejar } from '../src/main.js'
import { crearFake, crearFakeUsers } from '../../_comun/fake.js'

const AHORA = new Date('2026-12-17T12:00:00Z')
const montar = () => {
  const tdb = crearFake({ perfiles: { cap: { nombre: 'Aux', rol: 'capturista', activo: true, email: 'c@x.mx', debe_cambiar: true } } })
  const users = crearFakeUsers()
  users._u.set('cap', { $id: 'cap', email: 'c@x.mx', password: 'Actual-Temporal-1', sesiones: 1 })
  const verificarPassword = async (email, pass) => users._u.get('cap').email === email && users._u.get('cap').password === pass
  return { tdb, users, verificarPassword }
}
const llamar = (m, uid, cuerpo) => manejar({ ...m, ahora: AHORA, uid, cuerpo })

test('sin sesión → 401', async () => { assert.equal((await llamar(montar(), undefined, { actual: 'a', nueva: 'b' })).status, 401) })
test('contraseña actual incorrecta → 403 y no cambia nada', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'cap', { actual: 'incorrecta-123456', nueva: 'Nueva-Contraseña-9' })).status, 403)
  assert.equal(m.users._u.get('cap').password, 'Actual-Temporal-1')
})
test('nueva de menos de 12 caracteres, o igual a la actual → 400', async () => {
  assert.equal((await llamar(montar(), 'cap', { actual: 'Actual-Temporal-1', nueva: 'Corta-123' })).status, 400)
  assert.equal((await llamar(montar(), 'cap', { actual: 'Actual-Temporal-1', nueva: 'Actual-Temporal-1' })).status, 400)
})
test('éxito: cambia la contraseña, limpia debe_cambiar, cierra sesiones y audita sin contraseñas', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'cap', { actual: 'Actual-Temporal-1', nueva: 'Nueva-Contraseña-9' })).status, 200)
  assert.equal(m.users._u.get('cap').password, 'Nueva-Contraseña-9'); assert.equal(m.users._u.get('cap').sesiones, 0)
  assert.equal((await m.tdb.getRow({ tableId: 'perfiles', rowId: 'cap' })).debe_cambiar, false)
  const aud = (await m.tdb.listRows({ tableId: 'auditoria' })).rows[0]
  assert.equal(aud.accion, 'cambiar_password'); assert.ok(!JSON.stringify(aud).includes('Nueva-Contraseña-9'))
})
test('política de Appwrite rechaza la nueva → 400 en español, no 500', async () => {
  const m = montar()
  m.users.updatePassword = async () => { throw Object.assign(new Error('The password you are trying to use has been exposed in a data breach'), { code: 400 }) }
  const r = await llamar(m, 'cap', { actual: 'Actual-Temporal-1', nueva: 'Nueva-Contraseña-9' })
  assert.equal(r.status, 400); assert.match(r.body.errores[0].mensaje, /filtraciones/i)
})
