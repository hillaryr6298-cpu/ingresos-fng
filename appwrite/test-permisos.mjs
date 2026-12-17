// Pruebas de seguridad contra Appwrite REAL: un usuario temporal por rol, matriz de permisos del diseño.
// Uso: APPWRITE_API_KEY=... APPWRITE_PROJECT=... node appwrite/test-permisos.mjs  (crea y borra sus propios datos de prueba)
import { Account, Client, Functions, ID, Query, TablesDB } from 'node-appwrite'
import { randomBytes } from 'node:crypto'
import { DB, ENDPOINT, FUNCION, PREFIJO_TABLAS, PROJECT, cliente } from './cliente.mjs'
import { conPrefijo } from './functions/_comun/prefijo.js'
import { etiquetaDeRol } from '../shared/dominio.ts'

const { tdb: admin, users } = cliente()
const sufijo = randomBytes(3).toString('hex')
const creados = { users: [], ingresos: [], catalogos: [] }
let pasadas = 0, falladas = 0
const ok = (cond, nombre, detalle = '') => { if (cond) { pasadas++; console.log('  ✔', nombre) } else { falladas++; console.log('  ✘', nombre, detalle) } }

const datos = (o = {}) => ({
  nombre: `Prueba ${sufijo} Uno`, base_id: 'laredo', area_id: 'operaciones', empresa_id: 'tnir', puesto_id: `zz-puesto-${sufijo}`,
  reclutador_id: `zz-rec-${sufijo}`, fecha_ingreso: '2026-11-02', tipo_movimiento: null, ...o,
})

async function crearUsuario(rol, tag = '') {
  const email = `t-${rol}${tag}-${sufijo}@fng-test.invalid`
  const password = `Prueba-${randomBytes(8).toString('hex')}`
  const u = await users.create({ userId: ID.unique(), email, password, name: `Prueba ${rol}` })
  creados.users.push(u.$id)
  await users.updateLabels({ userId: u.$id, labels: [etiquetaDeRol(rol)] })
  await admin.createRow({ databaseId: DB, tableId: 'perfiles', rowId: u.$id, data: { nombre: `PRUEBA ${rol.toUpperCase()}${tag}`, rol, activo: true, email, debe_cambiar: false } })
  return { id: u.$id, email, password, rol }
}

// Appwrite oculta el secreto de la sesión en clientes de servidor: se actúa como el usuario con un JWT.
async function sesion(u) {
  const anon = new Client().setEndpoint(ENDPOINT).setProject(PROJECT)
  const s = await new Account(anon).createEmailPasswordSession({ email: u.email, password: u.password })
  const { jwt } = await users.createJWT({ userId: u.id, sessionId: s.$id, duration: 900 })
  const c = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setJWT(jwt)
  const yo = await new Account(c).get()
  if (yo.$id !== u.id) throw new Error('El cliente de prueba no quedó autenticado')
  return { tdb: conPrefijo(new TablesDB(c), PREFIJO_TABLAS), fn: new Functions(c), sessionId: s.$id }
}
async function api(s, cuerpo, cabeceras = {}) {
  const e = await s.fn.createExecution({ functionId: FUNCION, body: JSON.stringify(cuerpo), async: false, xpath: '/', method: 'POST', headers: { 'content-type': 'application/json', ...cabeceras } })
  let body = {}
  try { body = JSON.parse(e.responseBody) } catch { /* vacío */ }
  return { status: e.responseStatusCode, body }
}
const rechaza = async (f) => { try { await f(); return false } catch (e) { return e.code === 401 || e.code === 403 } }
const lee = async (s, t) => { try { await s.tdb.listRows({ databaseId: DB, tableId: t, queries: [Query.limit(1)] }); return true } catch { return false } }
const ing = (s, accion, extra) => api(s, { modulo: 'ingresos', accion, ...extra })

try {
  // Catálogos temporales de prueba (el reclutador "viejo" está desactivado).
  for (const [t, id, activo] of [['puestos', `zz-puesto-${sufijo}`, true], ['reclutadores', `zz-rec-${sufijo}`, true], ['reclutadores', `zz-viejo-${sufijo}`, false]]) {
    await admin.createRow({ databaseId: DB, tableId: t, rowId: id, data: { nombre: id.toUpperCase(), alias: [], activo } }); creados.catalogos.push([t, id])
  }
  const U = {}
  for (const rol of ['admin', 'capturista', 'consulta']) U[rol] = await crearUsuario(rol)
  U.cap2 = await crearUsuario('capturista', '2')
  const S = {}
  for (const [k, u] of Object.entries(U)) S[k] = await sesion(u)
  console.log('Usuarios y sesiones de prueba listos')

  console.log('\n[Lectura por rol]')
  for (const k of ['admin', 'capturista', 'consulta'])
    for (const t of ['ingresos', 'bases', 'areas', 'empresas', 'puestos', 'reclutadores', 'perfiles']) ok(await lee(S[k], t), `${k} lee ${t}`)
  ok((await lee(S.admin, 'sueldos')) && (await lee(S.capturista, 'sueldos')), 'admin y capturista leen sueldos')
  ok(!(await lee(S.consulta, 'sueldos')), 'consulta NO lee sueldos')
  ok(await lee(S.admin, 'auditoria'), 'admin lee auditoria')
  ok(!(await lee(S.capturista, 'auditoria')) && !(await lee(S.consulta, 'auditoria')), 'capturista y consulta NO leen auditoria')

  console.log('\n[Escritura directa a tablas = prohibida para todos]')
  for (const k of ['admin', 'capturista', 'consulta'])
    for (const t of ['ingresos', 'sueldos', 'perfiles', 'auditoria', 'bases', 'reclutadores'])
      ok(await rechaza(() => S[k].tdb.createRow({ databaseId: DB, tableId: t, rowId: ID.unique(), data: { nombre: 'X' } })), `${k} no puede crear en ${t}`)
  ok(await rechaza(() => S.capturista.tdb.updateRow({ databaseId: DB, tableId: 'perfiles', rowId: U.capturista.id, data: { rol: 'admin' } })), 'capturista no puede autopromoverse')

  console.log('\n[Function api — ingresos]')
  let r = await ing(S.consulta, 'crear', { datos: datos() })
  ok(r.status === 403, 'consulta no puede crear (403)', JSON.stringify(r))
  r = await ing(S.capturista, 'crear', { datos: datos({ sueldo: { monto: 14000, tipo: 'MENSUAL' } }) })
  ok(r.status === 200 && r.body.doc?.version === 1, 'capturista crea ingreso con sueldo (200, versión 1)', JSON.stringify(r))
  const doc = r.body.doc; if (doc) creados.ingresos.push(doc.id)
  ok(!!(await S.capturista.tdb.getRow({ databaseId: DB, tableId: 'sueldos', rowId: doc.id }).catch(() => null)), 'capturista lee el sueldo recién creado')
  ok(await rechaza(() => S.consulta.tdb.getRow({ databaseId: DB, tableId: 'sueldos', rowId: doc.id })), 'consulta NO puede leer ese sueldo')
  r = await ing(S.admin, 'crear', { datos: datos({ nombre: ` PRUEBA  ${sufijo}  UNO ` }) })
  ok(r.status === 400 && r.body.errores?.some((e) => e.campo === 'nombre'), 'mismo nombre con otra grafía el mismo día → 400')
  r = await ing(S.admin, 'crear', { datos: datos({ fecha_ingreso: '2026-11-03' }) })
  ok(r.status === 200, 'mismo nombre otro día (reingreso) → 200', JSON.stringify(r)); if (r.body.doc) creados.ingresos.push(r.body.doc.id)
  r = await ing(S.capturista, 'crear', { datos: datos({ nombre: `Prueba ${sufijo} Viejo`, reclutador_id: `zz-viejo-${sufijo}` }) })
  ok(r.status === 400, 'no se puede asignar un reclutador desactivado a un ingreso nuevo (400)')
  r = await ing(S.capturista, 'actualizar', { id: doc.id, version: 1, datos: datos({ nota: 'a', sueldo: { monto: 755.78, tipo: 'DIARIO' } }) })
  ok(r.status === 200 && r.body.doc?.version === 2, 'actualizar (versión 2)', JSON.stringify(r))
  r = await ing(S.cap2, 'actualizar', { id: doc.id, version: 1, datos: datos({ nota: 'b' }) })
  ok(r.status === 409, 'versión vieja → 409', JSON.stringify(r))
  const [c1, c2] = await Promise.all([
    ing(S.capturista, 'actualizar', { id: doc.id, version: 2, datos: datos({ nota: 'A' }) }),
    ing(S.cap2, 'actualizar', { id: doc.id, version: 2, datos: datos({ nota: 'B' }) }),
  ])
  ok([c1.status, c2.status].sort().join() === '200,409', `dos ediciones simultáneas con la misma versión: una gana, otra 409 (${c1.status},${c2.status})`)
  const [d1, d2] = await Promise.all([
    ing(S.capturista, 'crear', { datos: datos({ nombre: `Prueba ${sufijo} Gemelo`, fecha_ingreso: '2026-11-04' }) }),
    ing(S.cap2, 'crear', { datos: datos({ nombre: `PRUEBA ${sufijo} GEMELO`, fecha_ingreso: '2026-11-04' }) }),
  ])
  for (const x of [d1, d2]) if (x.body.doc) creados.ingresos.push(x.body.doc.id)
  ok([d1.status, d2.status].sort().join() === '200,400', `dos altas simultáneas del mismo nombre y fecha: solo una (${d1.status},${d2.status})`)
  const vA = (await admin.getRow({ databaseId: DB, tableId: 'ingresos', rowId: doc.id })).version
  r = await ing(S.capturista, 'anular', { id: doc.id, version: vA, motivo: 'prueba' })
  ok(r.status === 200, 'anular (200)', JSON.stringify(r))
  r = await ing(S.capturista, 'crear', { datos: datos() })
  ok(r.status === 400 && /anulad/i.test(JSON.stringify(r.body.errores)), 'volver a capturar un ingreso anulado se rechaza avisando que está anulado')
  r = await ing(S.capturista, 'restaurar', { id: doc.id, version: vA + 1 })
  ok(r.status === 200, 'restaurar (200)', JSON.stringify(r))

  console.log('\n[Auditoría]')
  const aud = await S.admin.tdb.listRows({ databaseId: DB, tableId: 'auditoria', queries: [Query.equal('registro_id', [doc.id]), Query.limit(30)] })
  ok(aud.total >= 4, `la auditoría registró los cambios (${aud.total} filas)`)
  ok(aud.rows.every((a) => a.usuario_id && a.ts), 'cada fila indica quién y cuándo')

  console.log('\n[Function api — administración]')
  for (const k of ['capturista', 'consulta']) {
    r = await api(S[k], { modulo: 'usuarios', accion: 'crear', email: `x-${sufijo}@fng-test.invalid`, nombre: 'X', rol: 'consulta', passwordTemporal: 'Temporal-Larga-123' })
    ok(r.status === 403, `${k} no administra usuarios (403)`)
    r = await api(S[k], { modulo: 'catalogos', catalogo: 'bases', accion: 'crear', nombre: 'NO DEBE EXISTIR' })
    ok(r.status === 403, `${k} no administra catálogos (403)`)
    r = await api(S[k], { modulo: 'importar', filas: [], confirmar: false })
    ok(r.status === 403, `${k} no importa (403)`)
  }
  r = await api(S.admin, { modulo: 'usuarios', accion: 'crear', email: `n-${sufijo}@fng-test.invalid`, nombre: 'Nuevo', rol: 'capturista', passwordTemporal: 'corta' })
  ok(r.status === 400, 'contraseña temporal débil → 400')
  r = await api(S.admin, { modulo: 'usuarios', accion: 'crear', email: `n-${sufijo}@fng-test.invalid`, nombre: 'Nuevo', rol: 'capturista', passwordTemporal: 'Temporal-Larga-123' })
  ok(r.status === 200 && r.body.id, 'admin crea usuario', JSON.stringify(r))
  const nuevoId = r.body.id; if (nuevoId) creados.users.push(nuevoId)
  const lab = (await users.get({ userId: nuevoId })).labels
  ok(lab.length === 1 && lab[0] === 'capturista', `etiqueta asignada por el servidor (${lab})`)
  const nuevo = { id: nuevoId, email: `n-${sufijo}@fng-test.invalid`, password: 'Temporal-Larga-123' }
  let sn = await sesion(nuevo)
  r = await ing(sn, 'crear', { datos: datos({ nombre: `Prueba ${sufijo} Pendiente`, fecha_ingreso: '2026-11-05' }) })
  ok(r.status === 403 && /contraseña/i.test(r.body.mensaje ?? ''), 'con cambio de contraseña pendiente el servidor bloquea el resto de acciones (403)', JSON.stringify(r))
  r = await api(sn, { modulo: 'password', actual: 'Temporal-Larga-123', nueva: 'corta' })
  ok(r.status === 400, 'cambio de contraseña débil → 400')
  r = await api(sn, { modulo: 'password', actual: 'equivocada-xxxxx', nueva: 'Otra-Contraseña-456' })
  ok(r.status === 403, 'contraseña actual incorrecta → 403')
  r = await api(sn, { modulo: 'password', actual: 'Temporal-Larga-123', nueva: 'Otra-Contraseña-456' })
  ok(r.status === 200, 'cambio de contraseña correcto (200)', JSON.stringify(r))
  ok(await rechaza(() => sn.tdb.listRows({ databaseId: DB, tableId: 'bases' })), 'la sesión anterior queda cerrada tras cambiar la contraseña')
  sn = await sesion({ ...nuevo, password: 'Otra-Contraseña-456' })
  ok(!!sn.sessionId, 'inicia sesión con la nueva contraseña')

  console.log('\n[Usuario desactivado]')
  r = await api(S.admin, { modulo: 'usuarios', accion: 'desactivar', id: nuevoId })
  ok(r.status === 200, 'admin desactiva al usuario')
  ok(await rechaza(() => sn.tdb.listRows({ databaseId: DB, tableId: 'bases' })), 'su sesión activa deja de funcionar')
  ok(await rechaza(() => sesion({ ...nuevo, password: 'Otra-Contraseña-456' })), 'no puede iniciar sesión de nuevo')
  r = await api(S.admin, { modulo: 'usuarios', accion: 'desactivar', id: U.admin.id })
  ok(r.status === 400, 'un admin no puede desactivarse a sí mismo')

  console.log('\n[Suplantación, invitados y registro]')
  let sup
  try { sup = await ing(S.consulta, 'crear', { datos: datos({ nombre: `Prueba ${sufijo} Suplanta` }) }) } catch (e) { sup = { status: e.code } }
  ok(sup.status === 403, 'consulta no puede crear aunque lo intente (403)')
  try { sup = await api(S.consulta, { modulo: 'ingresos', accion: 'crear' }, { 'x-appwrite-user-id': U.admin.id }) } catch (e) { sup = { status: e.code } }
  ok(sup.status === 400 || sup.status === 403, `Appwrite rechaza cabeceras x-appwrite-* del cliente (${sup.status})`)
  const anon = new Client().setEndpoint(ENDPOINT).setProject(PROJECT)
  let bloqueado = false
  try { const e = await new Functions(anon).createExecution({ functionId: FUNCION, body: '{}', async: false, xpath: '/', method: 'POST', headers: { 'content-type': 'application/json' } }); bloqueado = e.responseStatusCode >= 400 } catch (e) { bloqueado = e.code === 401 || e.code === 403 }
  ok(bloqueado, 'invitado (sin sesión) no puede ejecutar la API')
  ok(await rechaza(() => conPrefijo(new TablesDB(anon), PREFIJO_TABLAS).listRows({ databaseId: DB, tableId: 'ingresos' })), 'invitado no lee ingresos')
  let registro = false
  try { await new Account(anon).create({ userId: ID.unique(), email: `anon-${sufijo}@fng-test.invalid`, password: 'Auditoria-Prueba-9x#Qz' }); registro = true } catch { /* cerrado */ }
  ok(!registro, 'el auto-registro está cerrado')
  if (registro) { const l = await users.list({ queries: [Query.equal('email', [`anon-${sufijo}@fng-test.invalid`])] }); for (const x of l.users) await users.delete({ userId: x.$id }) }
  let debil = true
  try { await new Account(new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setJWT((await users.createJWT({ userId: U.consulta.id, sessionId: S.consulta.sessionId, duration: 300 })).jwt)).updatePassword({ password: 'corta123', oldPassword: U.consulta.password }) } catch { debil = false }
  ok(!debil, 'la API directa rechaza una contraseña de 8 caracteres (política del proyecto)')
} catch (e) {
  falladas++
  console.log('✘ Error inesperado:', e.message, e.response ?? '')
} finally {
  console.log('\n[Limpieza]')
  for (const id of creados.ingresos) { await admin.deleteRow({ databaseId: DB, tableId: 'sueldos', rowId: id }).catch(() => {}); await admin.deleteRow({ databaseId: DB, tableId: 'ingresos', rowId: id }).catch(() => {}) }
  const sobrantes = await admin.listRows({ databaseId: DB, tableId: 'ingresos', queries: [Query.startsWith('nombre_norm', `PRUEBA ${sufijo.toUpperCase()}`), Query.limit(100)] }).catch(() => ({ rows: [] }))
  for (const f of sobrantes.rows) { await admin.deleteRow({ databaseId: DB, tableId: 'sueldos', rowId: f.$id }).catch(() => {}); await admin.deleteRow({ databaseId: DB, tableId: 'ingresos', rowId: f.$id }).catch(() => {}) }
  for (const [t, id] of creados.catalogos) await admin.deleteRow({ databaseId: DB, tableId: t, rowId: id }).catch(() => {})
  for (const id of creados.users) {
    const a = await admin.listRows({ databaseId: DB, tableId: 'auditoria', queries: [Query.equal('usuario_id', [id]), Query.limit(100)] }).catch(() => ({ rows: [] }))
    for (const x of a.rows) await admin.deleteRow({ databaseId: DB, tableId: 'auditoria', rowId: x.$id }).catch(() => {})
    await admin.deleteRow({ databaseId: DB, tableId: 'perfiles', rowId: id }).catch(() => {})
    await users.delete({ userId: id }).catch(() => {})
  }
  const resto = await admin.listRows({ databaseId: DB, tableId: 'perfiles', queries: [Query.contains('email', [`-${sufijo}@fng-test.invalid`]), Query.limit(50)] }).catch(() => ({ rows: [] }))
  console.log(`  usuarios de prueba restantes: ${resto.rows.length}`)
  console.log(`\nResultado: ${pasadas} pasaron, ${falladas} fallaron`)
  process.exit(falladas ? 1 : 0)
}
