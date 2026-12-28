import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { crearAcceso } from '../src/acceso.js'
import { crearApp } from '../src/app.js'
import { crearTdb } from '../src/tdb.js'
import { basePrueba } from './ayuda.js'

let bd, servidor, base
const PASS = 'Montaña-Azul-2026-x'
const errores = []

before(async () => {
  bd = await basePrueba('http')
  const acceso = crearAcceso(bd.pool, { fetch: async () => ({ ok: true, text: async () => '' }) })
  const tdb = crearTdb(bd.pool)
  for (const [id, rol, debe] of [['adm', 'admin', false], ['cap', 'capturista', false], ['con', 'consulta', false], ['nue', 'capturista', true]]) {
    await acceso.users.create({ userId: id, email: `${id}@fng.mx`, password: PASS, name: `Persona ${id}` })
    await tdb.createRow({ tableId: 'perfiles', rowId: id, data: { nombre: `Persona ${id}`, rol, activo: true, email: `${id}@fng.mx`, debe_cambiar: debe } })
  }
  for (const [t, id, nombre] of [['bases', 'laredo', 'LAREDO'], ['areas', 'op', 'OPERACIONES'], ['empresas', 'fng', 'FNG'], ['puestos', 'guardia', 'GUARDIA'], ['reclutadores', 'r1', 'ELENA']])
    await tdb.createRow({ tableId: t, rowId: id, data: { nombre, alias: [], activo: true } })
  servidor = createServer(crearApp({ pool: bd.pool, acceso, origenes: ['app://ingresos'], registrar: (m) => errores.push(m) }))
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${servidor.address().port}`
})
after(async () => { await new Promise((r) => servidor.close(r)); await bd.cerrar() })

const pedir = async (ruta, { metodo = 'GET', token, cuerpo, origen } = {}) => {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}), ...(origen ? { origin: origen } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  const texto = await r.text()
  return { status: r.status, cabeceras: r.headers, json: texto ? JSON.parse(texto) : null }
}
const entrar = async (id) => (await pedir('/sesion', { metodo: 'POST', cuerpo: { email: `${id}@fng.mx`, password: PASS } })).json.token
const datos = (o = {}) => ({ nombre: 'Rosa Elena Garza', base_id: 'laredo', area_id: 'op', empresa_id: 'fng', puesto_id: 'guardia', reclutador_id: 'r1', fecha_ingreso: '2026-12-10', tipo_movimiento: null, ...o })

test('salud', async () => {
  assert.deepEqual((await pedir('/salud')).json, { ok: true })
})

test('sesión: entrar, quién soy, salir', async () => {
  const t = await entrar('cap')
  const yo = await pedir('/sesion', { token: t })
  assert.equal(yo.status, 200); assert.deepEqual(yo.json, { $id: 'cap', email: 'cap@fng.mx', name: 'Persona cap' })
  assert.equal((await pedir('/sesion', { metodo: 'DELETE', token: t })).status, 200)
  assert.equal((await pedir('/sesion', { token: t })).status, 401)
  assert.equal((await pedir('/sesion', { metodo: 'POST', cuerpo: { email: 'cap@fng.mx', password: 'otra-cosa-larga' } })).status, 401)
})

test('sin token: /api, /filas y /cambios responden 401', async () => {
  assert.equal((await pedir('/api', { metodo: 'POST', cuerpo: { modulo: 'ingresos' } })).status, 401)
  assert.equal((await pedir('/filas/ingresos')).status, 401)
  assert.equal((await pedir('/cambios?desde=2026-01-01T00:00:00Z')).status, 401)
})

test('capturista crea un ingreso con sueldo; dos guardados con la misma versión → uno gana y el otro recibe 409', async () => {
  const t = await entrar('cap')
  const r = await pedir('/api', { metodo: 'POST', token: t, cuerpo: { modulo: 'ingresos', accion: 'crear', datos: datos({ sueldo: { monto: 300, tipo: 'DIARIO' } }) } })
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.doc.version, 1); assert.deepEqual(r.json.doc.sueldo, { monto: 300, tipo: 'DIARIO' })
  const id = r.json.doc.id
  const [a, b] = await Promise.all(['Uno', 'Dos'].map((n) => pedir('/api', { metodo: 'POST', token: t, cuerpo: { modulo: 'ingresos', accion: 'actualizar', id, version: 1, datos: datos({ nota: n }) } })))
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const perdedor = a.status === 409 ? a : b
  assert.equal(perdedor.json.actual.version, 2)
  const dup = await pedir('/api', { metodo: 'POST', token: t, cuerpo: { modulo: 'ingresos', accion: 'crear', datos: datos() } })
  assert.equal(dup.status, 400); assert.match(dup.json.errores[0].mensaje, /ya tiene un ingreso/)
})

test('lecturas por rol: consulta no ve sueldos ni auditoría; admin sí', async () => {
  const con = await entrar('con'), adm = await entrar('adm')
  assert.equal((await pedir('/filas/ingresos?q=' + encodeURIComponent('{"method":"limit","values":[100]}'), { token: con })).json.rows.length, 1)
  assert.equal((await pedir('/filas/sueldos', { token: con })).status, 403)
  assert.equal((await pedir('/filas/auditoria', { token: con })).status, 403)
  assert.equal((await pedir('/filas/sueldos', { token: adm })).json.rows.length, 1)
  const au = await pedir('/filas/auditoria?q=' + encodeURIComponent('{"method":"orderDesc","attribute":"ts"}'), { token: adm })
  assert.ok(au.json.rows.length >= 2)
  assert.equal((await pedir('/filas/perfiles/con', { token: con })).json.rol, 'consulta')
  assert.equal((await pedir('/filas/usuarios', { token: adm })).status, 404, 'la tabla de contraseñas no se puede leer')
  assert.equal((await pedir('/filas/ingresos?q=basura', { token: adm })).status, 400)
  assert.equal((await pedir('/filas/perfiles/%E0%A4%A', { token: adm })).status, 400)
})

test('/cambios: devuelve lo modificado desde la fecha; sueldos solo a quien puede verlos', async () => {
  const con = await entrar('con'), cap = await entrar('cap')
  const r1 = await pedir('/cambios?desde=2000-01-01T00:00:00Z', { token: con })
  assert.equal(r1.json.ingresos.length, 1); assert.equal(r1.json.sueldos, undefined); assert.ok(r1.json.hasta)
  const r2 = await pedir('/cambios?desde=2000-01-01T00:00:00Z', { token: cap })
  assert.equal(r2.json.sueldos.length, 1)
  assert.equal((await pedir('/cambios?desde=2999-01-01T00:00:00Z', { token: cap })).json.ingresos.length, 0)
  assert.equal((await pedir('/cambios?desde=ayer', { token: cap })).status, 400)
})

test('/cambios con "desde" de hace un minuto trae lo que se acaba de guardar (la base guarda en UTC)', async () => {
  const cap = await entrar('cap')
  const desde = new Date(Date.now() - 60_000).toISOString()
  const r = await pedir('/api', { metodo: 'POST', token: cap, cuerpo: { modulo: 'ingresos', accion: 'crear', datos: datos({ nombre: 'Recién Guardada', fecha_ingreso: '2026-12-11', sueldo: { monto: 280, tipo: 'DIARIO' } }) } })
  assert.equal(r.status, 200, JSON.stringify(r.json))
  const c = await pedir(`/cambios?desde=${encodeURIComponent(desde)}`, { token: cap })
  assert.ok(c.json.ingresos.some((f) => f.$id === r.json.doc.id), 'el ingreso nuevo aparece')
  assert.ok(c.json.sueldos.some((f) => f.$id === r.json.doc.id), 'su sueldo también')
  const delFuturo = await pedir(`/cambios?desde=${encodeURIComponent(new Date(Date.now() + 3_600_000).toISOString())}`, { token: cap })
  assert.equal(delFuturo.json.ingresos.length, 0)
})

test('cambio de contraseña obligatorio y luego cierra las sesiones', async () => {
  const t = await entrar('nue')
  const bloqueado = await pedir('/api', { metodo: 'POST', token: t, cuerpo: { modulo: 'ingresos', accion: 'crear', datos: datos({ nombre: 'Otra Persona' }) } })
  assert.equal(bloqueado.status, 403)
  const cambio = await pedir('/api', { metodo: 'POST', token: t, cuerpo: { modulo: 'password', actual: PASS, nueva: 'Otra-Clave-Segura-55' } })
  assert.equal(cambio.status, 200, JSON.stringify(cambio.json))
  assert.equal((await pedir('/sesion', { token: t })).status, 401)
  assert.equal((await pedir('/sesion', { metodo: 'POST', cuerpo: { email: 'nue@fng.mx', password: 'Otra-Clave-Segura-55' } })).status, 201)
})

test('admin crea usuario y lo desactiva: el nuevo ya no puede entrar', async () => {
  const adm = await entrar('adm')
  const r = await pedir('/api', { metodo: 'POST', token: adm, cuerpo: { modulo: 'usuarios', accion: 'crear', nombre: 'Nueva Auxiliar', email: 'nueva@fng.mx', rol: 'consulta', passwordTemporal: 'Temporal-XyZ-9876' } })
  assert.equal(r.status, 200, JSON.stringify(r.json))
  const tNueva = (await pedir('/sesion', { metodo: 'POST', cuerpo: { email: 'nueva@fng.mx', password: 'Temporal-XyZ-9876' } })).json.token
  assert.ok(tNueva)
  assert.equal((await pedir('/api', { metodo: 'POST', token: adm, cuerpo: { modulo: 'usuarios', accion: 'desactivar', id: r.json.id } })).status, 200)
  assert.equal((await pedir('/sesion', { token: tNueva })).status, 401)
  assert.equal((await pedir('/sesion', { metodo: 'POST', cuerpo: { email: 'nueva@fng.mx', password: 'Temporal-XyZ-9876' } })).status, 401)
})

test('admin importa filas y crea catálogos por la API', async () => {
  const adm = await entrar('adm')
  const c = await pedir('/api', { metodo: 'POST', token: adm, cuerpo: { modulo: 'catalogos', catalogo: 'bases', accion: 'crear', nombre: 'Monterrey' } })
  assert.equal(c.status, 200, JSON.stringify(c.json))
  const filas = [datos({ nombre: 'Persona Uno', fecha_ingreso: '2026-11-03' }), datos({ nombre: 'Persona Dos', fecha_ingreso: '2026-11-04', sueldo: { monto: 9000, tipo: 'MENSUAL' } })]
  const v = await pedir('/api', { metodo: 'POST', token: adm, cuerpo: { modulo: 'importar', filas } })
  assert.equal(v.json.validas, 2)
  const i = await pedir('/api', { metodo: 'POST', token: adm, cuerpo: { modulo: 'importar', filas, confirmar: true } })
  assert.equal(i.status, 200, JSON.stringify(i.json)); assert.equal(i.json.creadas, 2)
  const otra = await pedir('/api', { metodo: 'POST', token: adm, cuerpo: { modulo: 'importar', filas, confirmar: true, omitirExistentes: true } })
  assert.equal(otra.json.creadas, 0); assert.equal(otra.json.omitidas, 2)
})

test('CORS solo para la app; preflight; cuerpo enorme → 413; JSON roto → 400', async () => {
  const ok = await pedir('/salud', { origen: 'app://ingresos' })
  assert.equal(ok.cabeceras.get('access-control-allow-origin'), 'app://ingresos')
  const otro = await pedir('/salud', { origen: 'https://malo.example' })
  assert.equal(otro.cabeceras.get('access-control-allow-origin'), null)
  const pre = await fetch(base + '/api', { method: 'OPTIONS', headers: { origin: 'app://ingresos', 'access-control-request-method': 'POST' } })
  assert.equal(pre.status, 204); assert.match(pre.headers.get('access-control-allow-headers'), /authorization/)
  const enorme = await fetch(base + '/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(3 * 1024 * 1024) })
  assert.equal(enorme.status, 413)
  const roto = await fetch(base + '/sesion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{no' })
  assert.equal(roto.status, 400)
  assert.equal((await pedir('/no-existe')).status, 404)
  assert.deepEqual(errores, [], 'ningún error interno')
})
