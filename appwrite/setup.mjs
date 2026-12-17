// Crea (de forma idempotente) la base de datos, tablas, columnas, índices, permisos y datos semilla.
// Uso: APPWRITE_API_KEY=... APPWRITE_PROJECT=... node appwrite/setup.mjs
import { Permission, Query, Role } from 'node-appwrite'
import { cliente, DB } from './cliente.mjs'
import { ROLES, TIPOS_MOVIMIENTO, etiquetaDeRol } from '../shared/dominio.ts'
import { claveCatalogo } from '../shared/importacion.ts'

const { tdb } = cliente()
const leer = (roles) => roles.map((r) => Permission.read(Role.label(r)))
const TODOS = ROLES.map(etiquetaDeRol)
const CON_SUELDOS = ['admin', 'capturista']

const vc = (key, size, required = false, extra = {}) => ({ key, type: 'varchar', size, required, ...extra })
const catalogo = (id, nombre) => ({
  id, nombre, permisos: leer(TODOS),
  columnas: [vc('nombre', 80, true), vc('alias', 80, false, { array: true }), { key: 'activo', type: 'boolean', required: true }],
  indices: [{ key: 'u_nombre', type: 'unique', columns: ['nombre'] }],
})

const tablas = [
  catalogo('bases', 'Bases'), catalogo('areas', 'Áreas'), catalogo('empresas', 'Empresas'), catalogo('puestos', 'Puestos'), catalogo('reclutadores', 'Reclutadores'),
  {
    id: 'ingresos', nombre: 'Ingresos', permisos: leer(TODOS),
    columnas: [
      vc('nombre', 160, true), vc('nombre_norm', 160, true), vc('base_id', 36, true), vc('area_id', 36, true), vc('empresa_id', 36, true),
      vc('puesto_id', 36, true), vc('reclutador_id', 36, true), { key: 'fecha_ingreso', type: 'datetime', required: true },
      { key: 'anio', type: 'integer', required: true, min: 2000, max: 2200 }, { key: 'mes', type: 'integer', required: true, min: 1, max: 12 },
      { key: 'semana', type: 'integer', required: true, min: 1, max: 53 },
      { key: 'tipo_movimiento', type: 'enum', elements: [...TIPOS_MOVIMIENTO], required: false },
      vc('nota', 300), { key: 'anulado', type: 'boolean', required: true }, vc('motivo_anulacion', 300),
      { key: 'version', type: 'integer', required: true, min: 0, max: 1000000 }, vc('creado_por', 36, true),
    ],
    indices: [
      { key: 'u_nombre_fecha', type: 'unique', columns: ['nombre_norm', 'fecha_ingreso'] },
      { key: 'i_anio', type: 'key', columns: ['anio'] }, { key: 'i_reclutador', type: 'key', columns: ['reclutador_id'] },
      { key: 'i_nombre_norm', type: 'key', columns: ['nombre_norm'] },
    ],
  },
  {
    id: 'sueldos', nombre: 'Sueldos', permisos: leer(CON_SUELDOS),
    columnas: [{ key: 'monto', type: 'double', required: true, min: 0, max: 1e9 }, { key: 'tipo', type: 'enum', elements: ['DIARIO', 'MENSUAL'], required: true }],
    indices: [],
  },
  {
    id: 'perfiles', nombre: 'Perfiles', permisos: leer(TODOS),
    columnas: [vc('nombre', 100, true), { key: 'rol', type: 'enum', elements: [...ROLES], required: true }, { key: 'activo', type: 'boolean', required: true },
      vc('email', 255, true), { key: 'debe_cambiar', type: 'boolean', required: false, default: false }],
    indices: [],
  },
  {
    id: 'auditoria', nombre: 'Auditoría', permisos: leer(['admin']),
    columnas: [{ key: 'ts', type: 'datetime', required: true }, vc('usuario_id', 36, true), vc('usuario_nombre', 100, true), vc('entidad', 40, true),
      vc('registro_id', 36, true), vc('accion', 40, true), { key: 'antes', type: 'text', required: false }, { key: 'despues', type: 'text', required: false }],
    indices: [
      { key: 'i_ts', type: 'key', columns: ['ts'], orders: ['DESC'] }, { key: 'i_entidad', type: 'key', columns: ['entidad'] },
      { key: 'i_registro', type: 'key', columns: ['registro_id'] }, { key: 'i_usuario', type: 'key', columns: ['usuario_id'] },
    ],
  },
]

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const existe = async (f) => { try { await f(); return true } catch (e) { if (e.code === 404) return false; throw e } }

async function asegurarTabla(t) {
  if (await existe(() => tdb.getTable({ databaseId: DB, tableId: t.id }))) {
    await tdb.updateTable({ databaseId: DB, tableId: t.id, name: t.nombre, permissions: t.permisos, rowSecurity: false, enabled: true })
    console.log('= tabla', t.id)
    return
  }
  await tdb.createTable({ databaseId: DB, tableId: t.id, name: t.nombre, permissions: t.permisos, rowSecurity: false, columns: t.columnas, indexes: [] })
  console.log('+ tabla', t.id)
  for (let i = 0; i < 120; i++) {
    const { columns } = await tdb.listColumns({ databaseId: DB, tableId: t.id, queries: [Query.limit(100)] })
    if (columns.length >= t.columnas.length && columns.every((c) => c.status === 'available')) break
    if (columns.some((c) => c.status === 'failed')) throw new Error(`Columna fallida en ${t.id}`)
    await dormir(1500)
  }
  for (const ix of t.indices) {
    await tdb.createIndex({ databaseId: DB, tableId: t.id, key: ix.key, type: ix.type, columns: ix.columns, orders: ix.orders })
    console.log('  + índice', ix.key)
  }
}

/** Semilla: valores con la grafía correcta y alias de las variantes conocidas del Excel 2026. */
const SEMILLA = {
  empresas: [['FNG'], ['TNIR'], ['TERRENAL'], ['PLAGECO']],
  areas: [['ADMINISTRACION', ['ADMINISTACION', 'ADMONISTRACION']], ['OPERACIONES', ['OPERACION']]],
  bases: [['LAREDO'], ['CARDENAS'], ['CORPORATIVO'], ['PUEBLA'], ['SAN LUIS', ['SLP']], ['NAUCALPAN', ['NAUCALPAL']], ['ALTAMIRA'], ['MINATITLAN'],
    ['TIJUANA'], ['CUAUHTEMOC', ['CUATHEMOC']], ['TEX'], ['TOLUCA'], ['MOCTEZUMA'], ['PARAISO'], ['PESQUERIA'], ['MONTERREY'], ['ITALIKA-TOLUCA']],
}
async function semilla() {
  for (const [tabla, items] of Object.entries(SEMILLA))
    for (const [nombre, alias = []] of items) {
      const id = claveCatalogo(nombre).toLowerCase().replace(/\s+/g, '-')
      if (await existe(() => tdb.getRow({ databaseId: DB, tableId: tabla, rowId: id }))) continue
      await tdb.createRow({ databaseId: DB, tableId: tabla, rowId: id, data: { nombre, alias, activo: true } })
      console.log('+ semilla', tabla, nombre)
    }
}

if (!(await existe(() => tdb.get({ databaseId: DB })))) { await tdb.create({ databaseId: DB, name: 'Ingresos FNG' }); console.log('+ base de datos', DB) }
for (const t of tablas) await asegurarTabla(t)
await semilla()
console.log('Listo.')
