import test from 'node:test'
import assert from 'node:assert/strict'
import { manejar } from '../src/main.js'
import { crearFake } from '../../_comun/fake.js'

const AHORA = new Date('2026-12-17T12:00:00Z')
const semilla = () => ({
  perfiles: {
    adm: { nombre: 'Ana', rol: 'admin', activo: true }, cap: { nombre: 'Auxiliar', rol: 'capturista', activo: true },
    con: { nombre: 'Luis', rol: 'consulta', activo: true }, baja: { nombre: 'Baja', rol: 'capturista', activo: false },
  },
  bases: { laredo: { nombre: 'LAREDO', activo: true }, tex: { nombre: 'TEX', activo: false } },
  areas: { operaciones: { nombre: 'OPERACIONES', activo: true } },
  empresas: { tnir: { nombre: 'TNIR', activo: true } },
  puestos: { operador: { nombre: 'OPERADOR', activo: true } },
  reclutadores: { r1: { nombre: 'ELENA', activo: true }, r2: { nombre: 'DANIELA', activo: true }, viejo: { nombre: 'YA NO ESTA', activo: false } },
})
const montar = () => crearFake(semilla())
const datos = (o = {}) => ({
  nombre: 'José Muñoz Ibáñez', base_id: 'laredo', area_id: 'operaciones', empresa_id: 'tnir', puesto_id: 'operador',
  reclutador_id: 'r1', fecha_ingreso: '2026-12-10', tipo_movimiento: null, ...o,
})
const llamar = (tdb, uid, cuerpo) => manejar({ tdb, ahora: AHORA, uid, cuerpo })
const nuevo = async (tdb, d = datos(), uid = 'cap') => (await llamar(tdb, uid, { accion: 'crear', datos: d })).body.doc
const lista = async (tdb, t) => (await tdb.listRows({ tableId: t })).rows

test('sin identidad → 401', async () => {
  assert.equal((await llamar(montar(), undefined, { accion: 'crear', datos: datos() })).status, 401)
})
test('rol consulta → 403', async () => {
  assert.equal((await llamar(montar(), 'con', { accion: 'crear', datos: datos() })).status, 403)
})
test('perfil desactivado → 403', async () => {
  assert.equal((await llamar(montar(), 'baja', { accion: 'crear', datos: datos() })).status, 403)
})
test('acción desconocida → 400', async () => {
  assert.equal((await llamar(montar(), 'adm', { accion: 'borrar' })).status, 400)
})

test('crear guarda nombre con Ñ, nombre_norm, año/mes/semana, versión 1, auditoría y sueldo con el mismo id', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ sueldo: { monto: 14000, tipo: 'MENSUAL' } }) })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const f = await tdb.getRow({ tableId: 'ingresos', rowId: r.body.doc.id })
  assert.equal(f.nombre, 'JOSÉ MUÑOZ IBÁÑEZ'); assert.equal(f.nombre_norm, 'JOSE MUNOZ IBANEZ')
  assert.deepEqual([f.anio, f.mes, f.semana, f.version], [2026, 12, 50, 1])
  assert.equal((await tdb.getRow({ tableId: 'sueldos', rowId: r.body.doc.id })).monto, 14000)
  const aud = await lista(tdb, 'auditoria')
  assert.equal(aud.length, 1); assert.equal(aud[0].accion, 'crear'); assert.equal(aud[0].usuario_id, 'cap'); assert.equal(aud[0].antes, null)
})
test('sin sueldo en los datos no se escribe fila de sueldos', async () => {
  const tdb = montar()
  await nuevo(tdb)
  assert.equal((await lista(tdb, 'sueldos')).length, 0)
})
test('mismo nombre con otra grafía el mismo día → 400 en nombre; otro día → reingreso válido', async () => {
  const tdb = montar()
  await nuevo(tdb)
  const igual = await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ nombre: ' JOSE  MUNOZ  IBANEZ ' }) })
  assert.equal(igual.status, 400); assert.ok(igual.body.errores.some((e) => e.campo === 'nombre'))
  const otroDia = await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ fecha_ingreso: '2026-12-12' }) })
  assert.equal(otroDia.status, 200)
})
test('datos inválidos → 400 por campo y no escribe', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ fecha_ingreso: '31/12/2026' }) })
  assert.equal(r.status, 400); assert.ok(r.body.errores.some((e) => e.campo === 'fecha_ingreso'))
  assert.equal((await lista(tdb, 'ingresos')).length, 0)
})
test('catálogo inexistente o inactivo al crear → 400', async () => {
  const tdb = montar()
  assert.ok((await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ base_id: 'noexiste' }) })).body.errores.some((e) => e.campo === 'base_id'))
  assert.ok((await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ base_id: 'tex' }) })).body.errores.some((e) => e.campo === 'base_id'))
  assert.ok((await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ reclutador_id: 'viejo' }) })).body.errores.some((e) => e.campo === 'reclutador_id'))
})

test('actualizar incrementa la versión, audita antes/después y recalcula semana', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb)
  const r = await llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ fecha_ingreso: '2026-12-15', nota: 'corrección' }) })
  assert.equal(r.status, 200); assert.equal(r.body.doc.version, 2)
  assert.equal((await tdb.getRow({ tableId: 'ingresos', rowId: doc.id })).semana, 51)
  const a = (await lista(tdb, 'auditoria')).find((x) => x.accion === 'actualizar')
  assert.match(a.antes, /2026-12-10/); assert.match(a.despues, /2026-12-15/)
})
test('versión vieja → 409 con la versión actual y sin escribir', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb)
  await llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ nota: 'a' }) })
  const r = await llamar(tdb, 'adm', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ nota: 'b' }) })
  assert.equal(r.status, 409); assert.equal(r.body.actual.nota, 'a')
  assert.equal((await tdb.getRow({ tableId: 'ingresos', rowId: doc.id })).nota, 'a')
})
test('dos actualizaciones simultáneas con la misma versión: una gana, la otra 409', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb)
  const [a, b] = await Promise.all([
    llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ nota: 'A' }) }),
    llamar(tdb, 'adm', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ nota: 'B' }) }),
  ])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const f = await tdb.getRow({ tableId: 'ingresos', rowId: doc.id })
  assert.equal(f.version, 2); assert.equal(f.nota, a.status === 200 ? 'A' : 'B')
})
test('dos altas simultáneas del mismo nombre y fecha: la restricción única deja solo una (400)', async () => {
  const tdb = montar()
  const [a, b] = await Promise.all([
    llamar(tdb, 'cap', { accion: 'crear', datos: datos() }),
    llamar(tdb, 'adm', { accion: 'crear', datos: datos({ nombre: 'jose muñoz ibáñez' }) }),
  ])
  assert.deepEqual([a.status, b.status].sort(), [200, 400])
  assert.equal((await lista(tdb, 'ingresos')).length, 1)
})
test('actualizar el sueldo reemplaza la fila; sueldo null la borra', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb, datos({ sueldo: { monto: 14000, tipo: 'MENSUAL' } }))
  await llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ sueldo: { monto: 755.78, tipo: 'DIARIO' } }) })
  const s = await tdb.getRow({ tableId: 'sueldos', rowId: doc.id })
  assert.deepEqual([s.monto, s.tipo], [755.78, 'DIARIO'])
  await llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 2, datos: datos({ sueldo: null }) })
  assert.equal((await lista(tdb, 'sueldos')).length, 0)
})
test('un reclutador inactivo NO bloquea editar ni anular un ingreso viejo, pero no se puede asignar a uno nuevo', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb)
  await tdb.updateRow({ tableId: 'reclutadores', rowId: 'r1', data: { activo: false } })
  const edit = await llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 1, datos: datos({ nota: 'sigue editable' }) })
  assert.equal(edit.status, 200, JSON.stringify(edit.body))
  const anul = await llamar(tdb, 'cap', { accion: 'anular', id: doc.id, version: 2, motivo: 'captura duplicada' })
  assert.equal(anul.status, 200, JSON.stringify(anul.body))
  const nuevoCon = await llamar(tdb, 'cap', { accion: 'crear', datos: datos({ nombre: 'OTRA PERSONA', reclutador_id: 'r1' }) })
  assert.equal(nuevoCon.status, 400)
})
test('anular exige motivo, la fila sigue existiendo y no se puede editar hasta restaurar', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb)
  assert.equal((await llamar(tdb, 'cap', { accion: 'anular', id: doc.id, version: 1, motivo: '  ' })).status, 400)
  assert.equal((await llamar(tdb, 'cap', { accion: 'anular', id: doc.id, version: 1, motivo: 'error de captura' })).status, 200)
  const f = await tdb.getRow({ tableId: 'ingresos', rowId: doc.id })
  assert.equal(f.anulado, true); assert.equal(f.motivo_anulacion, 'error de captura')
  assert.equal((await llamar(tdb, 'cap', { accion: 'actualizar', id: doc.id, version: 2, datos: datos() })).status, 400)
  assert.equal((await llamar(tdb, 'cap', { accion: 'restaurar', id: doc.id, version: 2 })).status, 200)
  assert.equal((await tdb.getRow({ tableId: 'ingresos', rowId: doc.id })).anulado, false)
})
test('volver a capturar a alguien ya anulado ese día se rechaza y avisa que está anulado', async () => {
  const tdb = montar()
  const doc = await nuevo(tdb)
  await llamar(tdb, 'cap', { accion: 'anular', id: doc.id, version: 1, motivo: 'x' })
  const r = await llamar(tdb, 'cap', { accion: 'crear', datos: datos() })
  assert.equal(r.status, 400); assert.match(r.body.errores.find((e) => e.campo === 'nombre').mensaje, /anulad/i)
})
test('ingreso inexistente → 404', async () => {
  assert.equal((await llamar(montar(), 'cap', { accion: 'actualizar', id: 'nada', version: 1, datos: datos() })).status, 404)
})
