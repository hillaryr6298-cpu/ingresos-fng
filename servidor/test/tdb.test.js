import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { Query } from '../../appwrite/functions/_comun/consultas.js'
import { crearTdb } from '../src/tdb.js'
import { basePrueba } from './ayuda.js'

let bd, tdb
before(async () => { bd = await basePrueba('tdb'); tdb = crearTdb(bd.pool) })
after(async () => { await bd.cerrar() })

const ingreso = (o = {}) => ({
  nombre: 'José Muñoz', nombre_norm: 'JOSE MUNOZ', base_id: 'laredo', area_id: 'op', empresa_id: 'fng', puesto_id: 'guardia', reclutador_id: 'r1',
  fecha_ingreso: '2026-12-10T00:00:00.000+00:00', anio: 2026, mes: 12, semana: 50, tipo_movimiento: null, nota: '', anulado: false,
  motivo_anulacion: '', version: 1, creado_por: 'u1', ...o,
})

test('catálogo: crear, leer con $id, alias como arreglo y activo como booleano', async () => {
  const f = await tdb.createRow({ databaseId: 'fng', tableId: 'bases', rowId: 'laredo', data: { nombre: 'LAREDO', alias: ['LRD'], activo: true } })
  assert.equal(f.$id, 'laredo'); assert.deepEqual(f.alias, ['LRD']); assert.equal(f.activo, true)
  const g = await tdb.getRow({ tableId: 'bases', rowId: 'laredo' })
  assert.deepEqual({ $id: g.$id, nombre: g.nombre, alias: g.alias, activo: g.activo }, { $id: 'laredo', nombre: 'LAREDO', alias: ['LRD'], activo: true })
})

test('getRow inexistente → 404; id repetido → 409; columna desconocida → 400', async () => {
  await assert.rejects(tdb.getRow({ tableId: 'bases', rowId: 'nada' }), { code: 404 })
  await tdb.createRow({ tableId: 'areas', rowId: 'op', data: { nombre: 'OPERACIONES', alias: [], activo: true } })
  await assert.rejects(tdb.createRow({ tableId: 'areas', rowId: 'op', data: { nombre: 'OTRA', alias: [], activo: true } }), { code: 409 })
  await assert.rejects(tdb.createRow({ tableId: 'areas', rowId: 'x', data: { nombre: 'X', alias: [], activo: true, inventada: 1 } }), { code: 400 })
  await assert.rejects(tdb.getRow({ tableId: 'tabla_que_no_existe', rowId: 'x' }), { code: 404 })
})

test('ingresos: id único generado, fechas como Appwrite y único nombre+fecha → 409', async () => {
  const f = await tdb.createRow({ tableId: 'ingresos', rowId: 'unique()', data: ingreso() })
  assert.match(f.$id, /^[0-9a-f]{20}$/)
  assert.equal(f.fecha_ingreso, '2026-12-10T00:00:00.000+00:00')
  assert.equal(f.anulado, false); assert.equal(f.version, 1); assert.equal(f.tipo_movimiento, null)
  await assert.rejects(tdb.createRow({ tableId: 'ingresos', rowId: 'otro', data: ingreso({ nombre: 'JOSE MUNOZ' }) }), { code: 409 })
})

test('updateRow cambia solo lo indicado; inexistente → 404; choque de único → 409', async () => {
  await tdb.createRow({ tableId: 'ingresos', rowId: 'a1', data: ingreso({ nombre_norm: 'ANA', fecha_ingreso: '2026-12-01T00:00:00.000+00:00' }) })
  await tdb.createRow({ tableId: 'ingresos', rowId: 'a2', data: ingreso({ nombre_norm: 'ANA', fecha_ingreso: '2026-12-02T00:00:00.000+00:00' }) })
  const f = await tdb.updateRow({ tableId: 'ingresos', rowId: 'a1', data: { anulado: true, motivo_anulacion: 'duplicado' } })
  assert.equal(f.anulado, true); assert.equal(f.motivo_anulacion, 'duplicado'); assert.equal(f.nombre_norm, 'ANA')
  await assert.rejects(tdb.updateRow({ tableId: 'ingresos', rowId: 'zz', data: { nota: 'x' } }), { code: 404 })
  await assert.rejects(tdb.updateRow({ tableId: 'ingresos', rowId: 'a2', data: { fecha_ingreso: '2026-12-01T00:00:00.000+00:00' } }), { code: 409 })
})

test('incrementRowColumn con máximo: solo uno de dos guardados simultáneos avanza la versión', async () => {
  await tdb.createRow({ tableId: 'ingresos', rowId: 'v1', data: ingreso({ nombre_norm: 'VERSION', version: 3 }) })
  const intentos = await Promise.allSettled([1, 2].map(() => tdb.incrementRowColumn({ tableId: 'ingresos', rowId: 'v1', column: 'version', value: 1, max: 4 })))
  assert.equal(intentos.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(intentos.find((r) => r.status === 'rejected').reason.code, 400)
  assert.equal((await tdb.getRow({ tableId: 'ingresos', rowId: 'v1' })).version, 4)
  await assert.rejects(tdb.incrementRowColumn({ tableId: 'ingresos', rowId: 'nada', column: 'version', max: 9 }), { code: 404 })
})

test('deleteRow borra; repetirlo → 404', async () => {
  await tdb.createRow({ tableId: 'sueldos', rowId: 's1', data: { monto: 250.5, tipo: 'DIARIO' } })
  assert.equal((await tdb.getRow({ tableId: 'sueldos', rowId: 's1' })).monto, 250.5)
  await tdb.deleteRow({ tableId: 'sueldos', rowId: 's1' })
  await assert.rejects(tdb.deleteRow({ tableId: 'sueldos', rowId: 's1' }), { code: 404 })
})

test('listRows: equal, startsWith, límite y cursor en orden de alta', async () => {
  for (const n of ['p1', 'p2', 'p3', 'p4']) await tdb.createRow({ tableId: 'puestos', rowId: n, data: { nombre: `PUESTO ${n}`, alias: [], activo: n !== 'p3' } })
  const activos = await tdb.listRows({ tableId: 'puestos', queries: [Query.equal('activo', [true]), Query.limit(100)] })
  assert.deepEqual(activos.rows.map((r) => r.$id), ['p1', 'p2', 'p4']); assert.equal(activos.total, 3)
  const p1 = await tdb.listRows({ tableId: 'puestos', queries: [Query.limit(2)] })
  const p2 = await tdb.listRows({ tableId: 'puestos', queries: [Query.limit(2), Query.cursorAfter(p1.rows[1].$id)] })
  assert.deepEqual([...p1.rows, ...p2.rows].map((r) => r.$id), ['p1', 'p2', 'p3', 'p4'])
  const pre = await tdb.listRows({ tableId: 'puestos', queries: [Query.startsWith('nombre', 'PUESTO p_')] })
  assert.equal(pre.total, 0, 'el comodín _ de LIKE se toma literal')
  const varios = await tdb.listRows({ tableId: 'puestos', queries: [Query.equal('$id', ['p2', 'p4'])] })
  assert.deepEqual(varios.rows.map((r) => r.$id), ['p2', 'p4'])
  assert.equal((await tdb.listRows({ tableId: 'puestos', queries: [Query.equal('nombre', [])] })).total, 0)
})

test('listRows: orden descendente por fecha con cursor estable', async () => {
  const ts = ['2026-12-01T10:00:00.000Z', '2026-12-03T10:00:00.000Z', '2026-12-02T10:00:00.000Z', '2026-12-03T10:00:00.000Z']
  for (const [i, t] of ts.entries())
    await tdb.createRow({ tableId: 'auditoria', rowId: `au${i}`, data: { ts: t, usuario_id: 'u', usuario_nombre: 'U', entidad: 'ingresos', registro_id: 'r', accion: 'crear', antes: null, despues: '{}' } })
  const a = await tdb.listRows({ tableId: 'auditoria', queries: [Query.orderDesc('ts'), Query.limit(2)] })
  const b = await tdb.listRows({ tableId: 'auditoria', queries: [Query.orderDesc('ts'), Query.limit(2), Query.cursorAfter(a.rows[1].$id)] })
  assert.deepEqual([...a.rows, ...b.rows].map((r) => r.$id), ['au3', 'au1', 'au2', 'au0'])
  assert.equal(a.rows[0].ts, '2026-12-03T10:00:00.000+00:00')
})

test('consulta sobre columna no permitida → 400', async () => {
  await assert.rejects(tdb.listRows({ tableId: 'puestos', queries: [Query.equal('nombre; DROP TABLE x', ['a'])] }), { code: 400 })
  await assert.rejects(tdb.listRows({ tableId: 'puestos', queries: [Query.orderDesc('1')] }), { code: 400 })
})

test('updateRow con los mismos valores no se confunde con "no existe"', async () => {
  await tdb.createRow({ tableId: 'empresas', rowId: 'fng', data: { nombre: 'FNG', alias: [], activo: true } })
  const f = await tdb.updateRow({ tableId: 'empresas', rowId: 'fng', data: { activo: true } })
  assert.equal(f.activo, true)
})