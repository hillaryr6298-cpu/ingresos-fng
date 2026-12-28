import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { hash } from '@node-rs/argon2'
import { crearAcceso } from '../src/acceso.js'
import { crearAdmin, sembrarCatalogos } from '../src/arranque.js'
import { juntar } from '../src/juntar.js'
import { crearTdb } from '../src/tdb.js'
import { basePrueba } from './ayuda.js'

// Escenario: la base nueva arrancó desde cero (catálogos iniciales + cuentas nuevas + capturas nuevas)
// y después llega lo exportado de Appwrite para juntarlo.
let bd, tdb, jefaNueva
before(async () => {
  bd = await basePrueba('juntar')
  tdb = crearTdb(bd.pool)
  await sembrarCatalogos(bd.pool)
  const acc = crearAcceso(bd.pool, { fetch: async () => ({ ok: false }) })
  jefaNueva = (await crearAdmin(bd.pool, acc, { email: 'jefa@fng.mx', nombre: 'Jefa', password: 'Mesa-Azul-Cobre-2027' })).id
  // Catálogo capturado en la base nueva con el mismo nombre que uno viejo (otro id).
  await tdb.createRow({ tableId: 'reclutadores', rowId: 'rnuevo', data: { nombre: 'ELENA', alias: [], activo: true } })
  await tdb.createRow({ tableId: 'puestos', rowId: 'pnuevo', data: { nombre: 'GUARDIA', alias: [], activo: true } })
  const ingreso = (id, nombre, fecha) => tdb.createRow({ tableId: 'ingresos', rowId: id, data: {
    nombre, nombre_norm: nombre.toUpperCase(), base_id: 'laredo', area_id: 'operaciones', empresa_id: 'fng', puesto_id: 'pnuevo', reclutador_id: 'rnuevo',
    fecha_ingreso: fecha, anio: 2026, mes: 12, semana: 53, tipo_movimiento: null, nota: null, anulado: false, motivo_anulacion: null, version: 1, creado_por: jefaNueva } })
  await ingreso('n1', 'Rosa Garza', '2026-12-10T00:00:00.000+00:00') // la misma persona y fecha que una vieja
  await ingreso('n2', 'Pedro Nuevo', '2026-12-29T00:00:00.000+00:00')
  await tdb.createRow({ tableId: 'sueldos', rowId: 'n1', data: { monto: 400, tipo: 'DIARIO' } })
})
after(async () => { await bd.cerrar() })

const meta = (id, extra = {}) => ({ $id: id, $createdAt: '2026-12-17T18:00:00.000+00:00', $updatedAt: '2026-12-18T09:30:00.000+00:00', ...extra })
const ing = (id, nombre, fecha, extra = {}) => meta(id, {
  nombre, nombre_norm: nombre.toUpperCase(), base_id: 'san-luis', area_id: 'operaciones', empresa_id: 'fng', puesto_id: 'guardia', reclutador_id: 'r1',
  fecha_ingreso: fecha, anio: 2026, mes: 11, semana: 47, tipo_movimiento: 'SUSTITUCION', nota: null, anulado: false, motivo_anulacion: null, version: 2, creado_por: 'u1', ...extra,
})
const viejo = async () => ({
  tablas: {
    bases: [meta('san-luis', { nombre: 'SAN LUIS', alias: ['SLP'], activo: true }), meta('saltillo', { nombre: 'SALTILLO', alias: [], activo: true })],
    areas: [meta('operaciones', { nombre: 'OPERACIONES', alias: ['OPERACION'], activo: true })],
    empresas: [meta('fng', { nombre: 'FNG', alias: [], activo: true })],
    puestos: [meta('guardia', { nombre: 'GUARDIA', alias: [], activo: true })],
    reclutadores: [meta('r1', { nombre: 'ELENA', alias: [], activo: true }), meta('r2', { nombre: 'MARIO', alias: [], activo: true })],
    perfiles: [meta('u1', { nombre: 'Jefa', rol: 'admin', activo: true, email: 'jefa@fng.mx', debe_cambiar: false }),
      meta('u2', { nombre: 'Capturista Vieja', rol: 'capturista', activo: true, email: 'cap@fng.mx', debe_cambiar: false })],
    ingresos: [
      ing('v1', 'Juan Viejo', '2026-11-20T00:00:00.000+00:00', { reclutador_id: 'r2', creado_por: 'u2' }),
      ing('v2', 'Rosa Garza', '2026-12-10T00:00:00.000+00:00'),
    ],
    sueldos: [meta('v1', { monto: 300, tipo: 'DIARIO' }), meta('v2', { monto: 999, tipo: 'DIARIO' })],
    auditoria: [
      meta('a1', { ts: '2026-11-20T18:00:01.123+00:00', usuario_id: 'u1', usuario_nombre: 'Jefa', entidad: 'ingresos', registro_id: 'v1', accion: 'crear', antes: null, despues: '{}' }),
      meta('a2', { ts: '2026-11-21T18:00:01.123+00:00', usuario_id: 'u2', usuario_nombre: 'Capturista Vieja', entidad: 'reclutadores', registro_id: 'r1', accion: 'crear', antes: null, despues: '{}' }),
    ],
  },
  usuarios: [
    { $id: 'u1', email: 'Jefa@FNG.mx', name: 'Jefa', status: true, labels: ['admin'], password: 'hash-viejo-no-usar', hash: 'argon2', hashOptions: null, $createdAt: '2026-10-01T00:00:00.000+00:00', $updatedAt: '2026-10-01T00:00:00.000+00:00' },
    { $id: 'u2', email: 'cap@fng.mx', name: 'Capturista Vieja', status: true, labels: ['capturista'], password: await hash('Clave-De-Captura-2026', { memoryCost: 7168, timeCost: 5, parallelism: 1 }), hash: 'argon2', hashOptions: null, $createdAt: '2026-10-01T00:00:00.000+00:00', $updatedAt: '2026-10-01T00:00:00.000+00:00' },
  ],
})

const contar = async (t) => Number((await bd.pool.query(`SELECT COUNT(*) n FROM \`${t}\``))[0][0].n)

test('solo contar no escribe nada y avisa de la persona repetida', async () => {
  const antes = await contar('ingresos')
  const r = await juntar(bd.pool, await viejo(), { soloContar: true })
  assert.equal(await contar('ingresos'), antes)
  assert.deepEqual(r.repetidos.map((x) => [x.nombre, x.fecha]), [['Rosa Garza', '2026-12-10']])
  assert.equal(r.tablas.ingresos.agregadas, 1)
})

test('junta: catálogos por nombre, usuarios por correo, ingresos viejos ligados; lo nuevo no se toca', async () => {
  const r = await juntar(bd.pool, await viejo())
  // Catálogos: SAN LUIS ya estaba (semilla), ELENA y GUARDIA se capturaron con otro id, SALTILLO y MARIO son nuevos.
  assert.equal(await contar('reclutadores'), 2)
  assert.equal((await tdb.getRow({ tableId: 'bases', rowId: 'saltillo' })).nombre, 'SALTILLO')
  const v1 = await tdb.getRow({ tableId: 'ingresos', rowId: 'v1' })
  assert.deepEqual([v1.reclutador_id, v1.puesto_id, v1.base_id, v1.version], ['r2', 'pnuevo', 'san-luis', 2])
  assert.equal(v1.$createdAt, '2026-12-17T18:00:00.000+00:00')
  assert.equal((await tdb.getRow({ tableId: 'sueldos', rowId: 'v1' })).monto, 300)
  // La persona repetida: se queda la captura nueva con su sueldo; la vieja no entra.
  await assert.rejects(tdb.getRow({ tableId: 'ingresos', rowId: 'v2' }), { code: 404 })
  await assert.rejects(tdb.getRow({ tableId: 'sueldos', rowId: 'v2' }), { code: 404 })
  assert.equal((await tdb.getRow({ tableId: 'sueldos', rowId: 'n1' })).monto, 400)
  assert.equal(r.repetidos.length, 1)
  // Usuarios: la jefa ya existía con cuenta nueva (se queda su contraseña nueva); la capturista vieja entra con la suya.
  assert.equal(await contar('usuarios'), 2)
  const acc = crearAcceso(bd.pool, { fetch: async () => ({ ok: false }) })
  assert.ok((await acc.iniciarSesion({ email: 'jefa@fng.mx', password: 'Mesa-Azul-Cobre-2027', ip: '1.1.1.1' })).token)
  assert.ok((await acc.iniciarSesion({ email: 'cap@fng.mx', password: 'Clave-De-Captura-2026', ip: '1.1.1.1' })).token)
  assert.equal((await tdb.getRow({ tableId: 'perfiles', rowId: 'u2' })).rol, 'capturista')
  await assert.rejects(tdb.getRow({ tableId: 'perfiles', rowId: 'u1' }), { code: 404 })
  // Lo que hizo la jefa antes queda a nombre de su cuenta nueva.
  assert.equal((await tdb.getRow({ tableId: 'auditoria', rowId: 'a1' })).usuario_id, jefaNueva)
  assert.equal((await tdb.getRow({ tableId: 'auditoria', rowId: 'a2' })).registro_id, 'rnuevo')
  assert.equal((await tdb.getRow({ tableId: 'ingresos', rowId: 'n2' })).nombre, 'Pedro Nuevo')
})

test('repetir el juntado no duplica nada', async () => {
  const antes = {}
  for (const t of ['bases', 'reclutadores', 'ingresos', 'sueldos', 'perfiles', 'auditoria', 'usuarios']) antes[t] = await contar(t)
  const r = await juntar(bd.pool, await viejo())
  for (const t of Object.keys(antes)) assert.equal(await contar(t), antes[t], t)
  assert.equal(r.tablas.ingresos.agregadas, 0)
})
