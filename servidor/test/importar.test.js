import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { hash } from '@node-rs/argon2'
import { crearAcceso } from '../src/acceso.js'
import { importar } from '../src/importar.js'
import { crearTdb } from '../src/tdb.js'
import { basePrueba } from './ayuda.js'

let bd
before(async () => { bd = await basePrueba('importar') })
after(async () => { await bd.cerrar() })

const meta = (id, extra = {}) => ({ $id: id, $sequence: 1, $tableId: 'x', $databaseId: 'fng', $permissions: [], $createdAt: '2026-12-17T18:00:00.000+00:00', $updatedAt: '2026-12-18T09:30:00.000+00:00', ...extra })
const exportado = async () => ({
  tablas: {
    bases: [meta('laredo', { nombre: 'LAREDO', alias: ['LRD'], activo: true })],
    areas: [meta('op', { nombre: 'OPERACIONES', alias: [], activo: true })],
    empresas: [meta('fng', { nombre: 'FNG', alias: [], activo: true })],
    puestos: [meta('guardia', { nombre: 'GUARDIA', alias: [], activo: false })],
    reclutadores: [meta('r1', { nombre: 'ELENA', alias: [], activo: true })],
    perfiles: [meta('u1', { nombre: 'Ana', rol: 'admin', activo: true, email: 'ana@fng.mx', debe_cambiar: false }), meta('u2', { nombre: 'Sin Hash', rol: 'consulta', activo: true, email: 'sin@fng.mx', debe_cambiar: null })],
    ingresos: [meta('i1', {
      nombre: 'Rosa Garza', nombre_norm: 'ROSA GARZA', base_id: 'laredo', area_id: 'op', empresa_id: 'fng', puesto_id: 'guardia', reclutador_id: 'r1',
      fecha_ingreso: '2026-12-10T00:00:00.000+00:00', anio: 2026, mes: 12, semana: 50, tipo_movimiento: 'SUSTITUCION', nota: null, anulado: true,
      motivo_anulacion: 'capturado dos veces', version: 3, creado_por: 'u1',
    })],
    sueldos: [meta('i1', { monto: 315.75, tipo: 'DIARIO' })],
    auditoria: [meta('a1', { ts: '2026-12-17T18:00:01.123+00:00', usuario_id: 'u1', usuario_nombre: 'Ana', entidad: 'ingresos', registro_id: 'i1', accion: 'crear', antes: null, despues: '{"nombre":"Rosa Garza"}' })],
  },
  usuarios: [
    { $id: 'u1', email: 'Ana@FNG.mx', name: 'Ana', status: true, labels: ['admin'], password: await hash('Clave-De-Ana-2026', { memoryCost: 7168, timeCost: 5, parallelism: 1 }), hash: 'argon2', hashOptions: { type: 'argon2', memoryCost: 7168, timeCost: 5, threads: 1 }, $createdAt: '2026-12-17T18:00:00.000+00:00', $updatedAt: '2026-12-17T18:00:00.000+00:00' },
    { $id: 'u2', email: 'sin@fng.mx', name: 'Sin Hash', status: true, labels: [], password: null, hash: null, hashOptions: null, $createdAt: '2026-12-17T18:00:00.000+00:00', $updatedAt: '2026-12-17T18:00:00.000+00:00' },
  ],
})

test('solo contar no escribe nada', async () => {
  const r = await importar(bd.pool, await exportado(), { soloContar: true })
  assert.deepEqual(r.tablas.ingresos, { leidas: 1, enBase: 0 })
  assert.deepEqual(r.usuarios.sinContrasena, ['sin@fng.mx'])
})

test('importa todo con ids, fechas y valores intactos; repetir no duplica', async () => {
  const datos = await exportado()
  await importar(bd.pool, datos)
  const r = await importar(bd.pool, datos)
  for (const [t, v] of Object.entries(r.tablas)) assert.equal(v.enBase, v.leidas, t)
  assert.equal(r.usuarios.enBase, 2)
  const tdb = crearTdb(bd.pool)
  const i = await tdb.getRow({ tableId: 'ingresos', rowId: 'i1' })
  assert.equal(i.fecha_ingreso, '2026-12-10T00:00:00.000+00:00'); assert.equal(i.anulado, true); assert.equal(i.version, 3); assert.equal(i.tipo_movimiento, 'SUSTITUCION')
  assert.equal(i.$createdAt, '2026-12-17T18:00:00.000+00:00'); assert.equal(i.$updatedAt, '2026-12-18T09:30:00.000+00:00')
  assert.equal((await tdb.getRow({ tableId: 'sueldos', rowId: 'i1' })).monto, 315.75)
  assert.deepEqual((await tdb.getRow({ tableId: 'bases', rowId: 'laredo' })).alias, ['LRD'])
  assert.equal((await tdb.getRow({ tableId: 'puestos', rowId: 'guardia' })).activo, false)
  assert.equal((await tdb.getRow({ tableId: 'auditoria', rowId: 'a1' })).ts, '2026-12-17T18:00:01.123+00:00')
})

test('los usuarios entran con su contraseña de Appwrite; sin hash no pueden entrar', async () => {
  const acc = crearAcceso(bd.pool, { fetch: async () => ({ ok: false }) })
  assert.ok((await acc.iniciarSesion({ email: 'ana@fng.mx', password: 'Clave-De-Ana-2026', ip: '1.1.1.1' })).token)
  await assert.rejects(acc.iniciarSesion({ email: 'sin@fng.mx', password: '', ip: '1.1.1.1' }), { code: 401 })
})

test('una columna desconocida detiene la tabla sin escribir nada de ella', async () => {
  const datos = await exportado()
  datos.tablas = { ...datos.tablas, bases: [...datos.tablas.bases, meta('nueva', { nombre: 'NUEVA', alias: [], activo: true, columna_rara: 1 })] }
  await assert.rejects(importar(bd.pool, datos), { code: 400 })
  const [[{ n }]] = await bd.pool.query("SELECT COUNT(*) n FROM bases WHERE id = 'nueva'")
  assert.equal(Number(n), 0)
})
