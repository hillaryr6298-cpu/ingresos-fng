import test from 'node:test'
import assert from 'node:assert/strict'
import { manejar } from '../src/main.js'
import { crearFake } from '../../_comun/fake.js'

const AHORA = new Date('2026-12-17T12:00:00Z')
const montar = () => crearFake({
  perfiles: { adm: { nombre: 'Ana', rol: 'admin', activo: true }, cap: { nombre: 'Aux', rol: 'capturista', activo: true } },
  bases: { laredo: { nombre: 'LAREDO', activo: true }, tex: { nombre: 'TEX', activo: false } },
  areas: { operaciones: { nombre: 'OPERACIONES', activo: true } }, empresas: { tnir: { nombre: 'TNIR', activo: true } },
  puestos: { operador: { nombre: 'OPERADOR', activo: true } }, reclutadores: { r1: { nombre: 'ELENA', activo: true } },
})
const fila = (n, o = {}) => ({
  nombre: `Persona ${n}`, base_id: 'laredo', area_id: 'operaciones', empresa_id: 'tnir', puesto_id: 'operador', reclutador_id: 'r1',
  fecha_ingreso: '2026-03-02', tipo_movimiento: null, ...o,
})
const llamar = (tdb, uid, cuerpo) => manejar({ tdb, ahora: AHORA, uid, cuerpo })
const lista = async (tdb, t) => (await tdb.listRows({ tableId: t })).rows

test('solo admin: capturista → 403', async () => {
  assert.equal((await llamar(montar(), 'cap', { filas: [fila(1)], confirmar: false })).status, 403)
})
test('sin confirmar valida y no escribe', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'adm', { filas: [fila(1), fila(2)], confirmar: false })
  assert.equal(r.status, 200); assert.equal(r.body.validas, 2); assert.deepEqual(r.body.errores, [])
  assert.equal((await lista(tdb, 'ingresos')).length, 0)
})
test('confirmar escribe ingresos, sueldos y una auditoría "importar" por fila', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'adm', { filas: [fila(1, { sueldo: { monto: 14000, tipo: 'MENSUAL' } }), fila(2)], confirmar: true })
  assert.equal(r.status, 200); assert.equal(r.body.creadas, 2)
  const ings = await lista(tdb, 'ingresos')
  assert.ok(ings.every((f) => f.version === 1 && f.creado_por === 'adm' && f.anio === 2026))
  assert.equal((await lista(tdb, 'sueldos')).length, 1)
  assert.equal((await lista(tdb, 'auditoria')).filter((a) => a.accion === 'importar').length, 2)
})
test('un error en cualquier fila impide escribir todo y señala la fila', async () => {
  const tdb = montar()
  const r = await llamar(tdb, 'adm', { filas: [fila(1), fila(2, { base_id: 'noexiste' })], confirmar: true })
  assert.equal(r.status, 400); assert.equal(r.body.errores[0].fila, 2)
  assert.equal((await lista(tdb, 'ingresos')).length, 0)
})
test('base inactiva, fecha inválida y duplicado dentro del lote → error por fila', async () => {
  const r = await llamar(montar(), 'adm', { filas: [fila(1, { base_id: 'tex' }), fila(2, { fecha_ingreso: 'x' }), fila(3), fila(3, { nombre: ' PERSONA  3 ' })], confirmar: false })
  assert.deepEqual([...new Set(r.body.errores.map((e) => e.fila))], [1, 2, 4])
})
test('duplicado contra lo ya guardado: error; con omitirExistentes se salta y se cuenta', async () => {
  const tdb = montar()
  await llamar(tdb, 'adm', { filas: [fila(1)], confirmar: true })
  const err = await llamar(tdb, 'adm', { filas: [fila(1, { nombre: 'PERSONA 1' }), fila(2)], confirmar: false })
  assert.equal(err.body.errores.length, 1); assert.equal(err.body.existentes, 1)
  const ok = await llamar(tdb, 'adm', { filas: [fila(1, { nombre: 'PERSONA 1' }), fila(2)], confirmar: true, omitirExistentes: true })
  assert.equal(ok.status, 200); assert.deepEqual([ok.body.creadas, ok.body.omitidas], [1, 1])
})
test('validar con omitirExistentes no marca error a las filas que ya existen (reimportar es idempotente)', async () => {
  const tdb = montar()
  await llamar(tdb, 'adm', { filas: [fila(1)], confirmar: true })
  const r = await llamar(tdb, 'adm', { filas: [fila(1, { nombre: 'PERSONA 1' }), fila(2)], confirmar: false, omitirExistentes: true })
  assert.equal(r.body.errores.length, 0); assert.deepEqual([r.body.validas, r.body.existentes], [1, 1])
})
test('si falla la escritura de una fila se revierte todo el lote (ingresos y sueldos)', async () => {
  const tdb = montar()
  const original = tdb.createRow.bind(tdb)
  let n = 0
  tdb.createRow = async (a) => { if (a.tableId === 'ingresos' && ++n === 3) throw new Error('boom'); return original(a) }
  const filas = [1, 2, 3, 4].map((i) => fila(i, { sueldo: { monto: 1000, tipo: 'MENSUAL' } }))
  await assert.rejects(() => llamar(tdb, 'adm', { filas, confirmar: true }))
  assert.equal((await lista(tdb, 'ingresos')).length, 0); assert.equal((await lista(tdb, 'sueldos')).length, 0)
})
test('límites: confirmar hasta 60 filas; validar hasta 600', async () => {
  const mil = (k) => Array.from({ length: k }, (_, i) => fila(i))
  assert.equal((await llamar(montar(), 'adm', { filas: mil(61), confirmar: true })).status, 400)
  assert.equal((await llamar(montar(), 'adm', { filas: mil(600), confirmar: false })).status, 200)
  assert.equal((await llamar(montar(), 'adm', { filas: mil(601), confirmar: false })).status, 400)
  assert.equal((await llamar(montar(), 'adm', { filas: [], confirmar: false })).status, 400)
})
