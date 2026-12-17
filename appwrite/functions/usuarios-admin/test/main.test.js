import test from 'node:test'
import assert from 'node:assert/strict'
import { manejar } from '../src/main.js'
import { crearFake, crearFakeUsers } from '../../_comun/fake.js'

const AHORA = new Date('2026-12-17T12:00:00Z')
const PASS = 'Temporal-2026-xyz'
const montar = () => {
  const tdb = crearFake({
    perfiles: {
      adm: { nombre: 'Ana', rol: 'admin', activo: true, email: 'a@x.mx', debe_cambiar: false },
      cap: { nombre: 'Aux', rol: 'capturista', activo: true, email: 'c@x.mx', debe_cambiar: false },
    },
  })
  const users = crearFakeUsers()
  users._u.set('adm', { $id: 'adm', email: 'a@x.mx', labels: ['admin'], status: true })
  users._u.set('cap', { $id: 'cap', email: 'c@x.mx', labels: ['capturista'], status: true, sesiones: 2 })
  return { tdb, users }
}
const llamar = (m, uid, cuerpo) => manejar({ ...m, ahora: AHORA, uid, cuerpo })

test('no admin → 403', async () => {
  assert.equal((await llamar(montar(), 'cap', { accion: 'crear', email: 'n@x.mx', nombre: 'N', rol: 'consulta', passwordTemporal: PASS })).status, 403)
})
test('crear: etiqueta del rol, perfil con cambio obligatorio y auditoría sin contraseña', async () => {
  const m = montar()
  const r = await llamar(m, 'adm', { accion: 'crear', email: 'Nuevo@X.mx', nombre: 'Nuevo', rol: 'consulta', passwordTemporal: PASS })
  assert.equal(r.status, 200)
  assert.deepEqual(m.users._u.get(r.body.id).labels, ['consulta'])
  assert.equal(m.users._u.get(r.body.id).email, 'nuevo@x.mx')
  const p = await m.tdb.getRow({ tableId: 'perfiles', rowId: r.body.id })
  assert.deepEqual([p.rol, p.activo, p.debe_cambiar], ['consulta', true, true])
  const aud = (await m.tdb.listRows({ tableId: 'auditoria' })).rows[0]
  assert.equal(aud.accion, 'crear'); assert.ok(!JSON.stringify(aud).includes(PASS))
})
test('contraseña de 11 caracteres, rol inválido o correo inválido → 400', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'adm', { accion: 'crear', email: 'g@x.mx', nombre: 'G', rol: 'consulta', passwordTemporal: 'Corta-1234' })).status, 400)
  assert.equal((await llamar(m, 'adm', { accion: 'crear', email: 'g@x.mx', nombre: 'G', rol: 'root', passwordTemporal: PASS })).status, 400)
  assert.equal((await llamar(m, 'adm', { accion: 'crear', email: 'no-es-correo', nombre: 'G', rol: 'consulta', passwordTemporal: PASS })).status, 400)
})
test('correo repetido → 409', async () => {
  assert.equal((await llamar(montar(), 'adm', { accion: 'crear', email: 'c@x.mx', nombre: 'Otro', rol: 'consulta', passwordTemporal: PASS })).status, 409)
})
test('política de contraseña rechazada por Appwrite → 400 explicado, no 500', async () => {
  const m = montar()
  m.users.create = async () => { throw Object.assign(new Error('Password must not contain personal data like name, email'), { code: 400 }) }
  const r = await llamar(m, 'adm', { accion: 'crear', email: 'g@x.mx', nombre: 'Gina', rol: 'consulta', passwordTemporal: PASS })
  assert.equal(r.status, 400); assert.match(r.body.errores[0].mensaje, /nombre|correo/i)
})
test('un admin no se desactiva ni se cambia el rol a sí mismo', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'adm', { accion: 'desactivar', id: 'adm' })).status, 400)
  assert.equal((await llamar(m, 'adm', { accion: 'cambiar_rol', id: 'adm', rol: 'consulta' })).status, 400)
})
test('desactivar bloquea la cuenta, borra sesiones y marca inactivo; activar la restablece', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'adm', { accion: 'desactivar', id: 'cap' })).status, 200)
  assert.equal(m.users._u.get('cap').status, false)
  assert.ok(m.users.llamadas.some((c) => c[0] === 'deleteSessions' && c[1] === 'cap'))
  assert.equal((await m.tdb.getRow({ tableId: 'perfiles', rowId: 'cap' })).activo, false)
  await llamar(m, 'adm', { accion: 'activar', id: 'cap' })
  assert.equal(m.users._u.get('cap').status, true)
})
test('cambiar_rol actualiza etiqueta y perfil', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'adm', { accion: 'cambiar_rol', id: 'cap', rol: 'consulta' })).status, 200)
  assert.deepEqual(m.users._u.get('cap').labels, ['consulta'])
  assert.equal((await m.tdb.getRow({ tableId: 'perfiles', rowId: 'cap' })).rol, 'consulta')
})
test('reset: cambia contraseña, exige cambio y cierra sesiones', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'adm', { accion: 'reset', id: 'cap', passwordTemporal: PASS })).status, 200)
  assert.equal(m.users._u.get('cap').password, PASS); assert.equal(m.users._u.get('cap').sesiones, 0)
  assert.equal((await m.tdb.getRow({ tableId: 'perfiles', rowId: 'cap' })).debe_cambiar, true)
})
test('cambiar_email: minúsculas, valida formato y repetido → 409', async () => {
  const m = montar()
  assert.equal((await llamar(m, 'adm', { accion: 'cambiar_email', id: 'cap', email: 'Nuevo@X.mx' })).status, 200)
  assert.equal(m.users._u.get('cap').email, 'nuevo@x.mx'); assert.equal((await m.tdb.getRow({ tableId: 'perfiles', rowId: 'cap' })).email, 'nuevo@x.mx')
  assert.equal((await llamar(m, 'adm', { accion: 'cambiar_email', id: 'cap', email: 'no-es-correo' })).status, 400)
  assert.equal((await llamar(m, 'adm', { accion: 'cambiar_email', id: 'cap', email: 'a@x.mx' })).status, 409)
})
test('usuario inexistente → 404', async () => {
  assert.equal((await llamar(montar(), 'adm', { accion: 'activar', id: 'nadie' })).status, 404)
})
