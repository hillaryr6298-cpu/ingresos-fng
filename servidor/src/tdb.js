// La misma interfaz de tablas que usaban las Functions con Appwrite (TablesDB), guardando en MySQL.
// Errores con `code` como Appwrite: 404 no existe, 409 duplicado, 400 dato o consulta no válidos.
import { ID, leerConsultas } from '../../appwrite/functions/_comun/consultas.js'
import { aMysql, deMysql } from './bd.js'

// Tipos: t texto, n número, b booleano, j JSON (arreglo), f fecha.
const CATALOGO = { nombre: 't', alias: 'j', activo: 'b' }
export const TABLAS = {
  bases: CATALOGO, areas: CATALOGO, empresas: CATALOGO, puestos: CATALOGO, reclutadores: CATALOGO,
  ingresos: {
    nombre: 't', nombre_norm: 't', base_id: 't', area_id: 't', empresa_id: 't', puesto_id: 't', reclutador_id: 't', fecha_ingreso: 'f',
    anio: 'n', mes: 'n', semana: 'n', tipo_movimiento: 't', nota: 't', anulado: 'b', motivo_anulacion: 't', version: 'n', creado_por: 't',
  },
  sueldos: { monto: 'n', tipo: 't' },
  perfiles: { nombre: 't', rol: 't', activo: 'b', email: 't', debe_cambiar: 'b' },
  auditoria: { ts: 'f', usuario_id: 't', usuario_nombre: 't', entidad: 't', registro_id: 't', accion: 't', antes: 't', despues: 't' },
}

const error = (code, mensaje) => Object.assign(new Error(mensaje), { code })
const columnasDe = (tableId) => {
  const c = Object.hasOwn(TABLAS, tableId) ? TABLAS[tableId] : null
  if (!c) throw error(404, `Tabla no encontrada: ${tableId}`)
  return c
}
/** Nombre de columna permitido en consultas ($id → id). */
const columnaConsulta = (cols, nombre) => {
  if (nombre === '$id') return 'id'
  if (Object.hasOwn(cols, nombre)) return nombre
  throw error(400, `Columna no válida en la consulta: ${nombre}`)
}

const aBd = (tipo, v) => {
  if (v === undefined || v === null) return null
  if (tipo === 'b') return v ? 1 : 0
  if (tipo === 'j') return JSON.stringify(v)
  if (tipo === 'f') return aMysql(v)
  return v
}
const deBd = (tipo, v) => {
  if (v === null || v === undefined) return tipo === 'j' ? [] : null
  if (tipo === 'b') return !!Number(v)
  if (tipo === 'j') return typeof v === 'string' ? JSON.parse(v) : v
  if (tipo === 'f') return deMysql(v)
  if (tipo === 'n') return Number(v)
  return v
}

/** Fila de MySQL → objeto como lo entregaba Appwrite. */
export function filaDe(tableId, r) {
  const cols = TABLAS[tableId]
  const f = { $id: r.id }
  for (const [c, tipo] of Object.entries(cols)) f[c] = deBd(tipo, r[c])
  f.$createdAt = deMysql(r.creado)
  f.$updatedAt = deMysql(r.actualizado)
  return f
}

/** Valida y convierte `data`; lanza 400 ante columnas que no existen. */
function preparar(cols, data) {
  const salida = {}
  for (const [c, v] of Object.entries(data ?? {})) {
    if (c.startsWith('$')) continue
    if (!Object.hasOwn(cols, c)) throw error(400, `Columna desconocida: ${c}`)
    salida[c] = aBd(cols[c], v)
  }
  return salida
}

/** Columnas convertidas al formato de MySQL (lo usa la migración). Lanza 400 ante columnas que no existen. */
export const columnasParaGuardar = (tableId, data) => preparar(columnasDe(tableId), data)

/** Traduce errores de MySQL a los códigos que esperan las Functions. */
function traducir(e) {
  if (e?.code && typeof e.code === 'number') return e
  if (e?.errno === 1062) return error(409, 'Ya existe un registro con esos datos.')
  if ([1048, 1364, 1366, 1406, 1264, 1292, 3140].includes(e?.errno)) return error(400, `Dato no válido: ${e.sqlMessage ?? e.message}`)
  return e
}

const escaparLike = (s) => String(s).replace(/[\\%_]/g, (m) => `\\${m}`)

export function crearTdb(pool) {
  async function leer(tableId, rowId, conexion = pool) {
    const [rs] = await conexion.query(`SELECT * FROM \`${tableId}\` WHERE id = ?`, [rowId])
    if (!rs.length) throw error(404, 'Registro no encontrado.')
    return filaDe(tableId, rs[0])
  }

  return {
    async getRow({ tableId, rowId }) {
      columnasDe(tableId)
      return leer(tableId, rowId)
    },

    async createRow({ tableId, rowId, data }) {
      const cols = columnasDe(tableId)
      const id = !rowId || rowId === 'unique()' ? ID.unique() : String(rowId)
      const d = preparar(cols, data)
      const nombres = ['id', ...Object.keys(d)]
      try {
        await pool.query(`INSERT INTO \`${tableId}\` (${nombres.map((n) => `\`${n}\``).join(', ')}) VALUES (${nombres.map(() => '?').join(', ')})`, [id, ...Object.values(d)])
      } catch (e) { throw traducir(e) }
      return leer(tableId, id)
    },

    async updateRow({ tableId, rowId, data }) {
      const cols = columnasDe(tableId)
      const d = preparar(cols, data)
      if (Object.keys(d).length) {
        try {
          const [r] = await pool.query(`UPDATE \`${tableId}\` SET ${Object.keys(d).map((n) => `\`${n}\` = ?`).join(', ')} WHERE id = ?`, [...Object.values(d), rowId])
          if (!r.affectedRows) throw error(404, 'Registro no encontrado.')
        } catch (e) { throw traducir(e) }
      }
      return leer(tableId, rowId)
    },

    async deleteRow({ tableId, rowId }) {
      columnasDe(tableId)
      const [r] = await pool.query(`DELETE FROM \`${tableId}\` WHERE id = ?`, [rowId])
      if (!r.affectedRows) throw error(404, 'Registro no encontrado.')
    },

    /** Suma atómica con tope: si el resultado pasaría de `max` no cambia nada y responde 400 (como Appwrite). */
    async incrementRowColumn({ tableId, rowId, column, value = 1, max = null }) {
      const cols = columnasDe(tableId)
      if (cols[column] !== 'n') throw error(400, `Columna no numérica: ${column}`)
      const tope = max === null || max === undefined ? '' : ` AND \`${column}\` + ? <= ?`
      const [r] = await pool.query(`UPDATE \`${tableId}\` SET \`${column}\` = \`${column}\` + ? WHERE id = ?${tope}`, [value, rowId, ...(tope ? [value, max] : [])])
      if (!r.affectedRows) {
        await leer(tableId, rowId) // 404 si no existe
        throw error(400, `Column "${column}" has reached the maximum value of ${max}`)
      }
      return leer(tableId, rowId)
    },

    async listRows({ tableId, queries = [] }) {
      const cols = columnasDe(tableId)
      const c = leerConsultas(queries)
      const donde = [], args = []
      for (const f of c.filtros) {
        const col = columnaConsulta(cols, f.columna)
        const tipo = col === 'id' ? 't' : cols[col]
        if (f.metodo === 'equal') {
          if (!f.valores.length) { donde.push('1 = 0'); continue }
          donde.push(`\`${col}\` IN (${f.valores.map(() => '?').join(', ')})`)
          args.push(...f.valores.map((v) => aBd(tipo, v)))
        } else {
          donde.push(`\`${col}\` LIKE ?`)
          args.push(`${escaparLike(f.valores[0] ?? '')}%`)
        }
      }
      const filtro = donde.length ? donde.join(' AND ') : '1 = 1'
      const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM \`${tableId}\` WHERE ${filtro}`, args)

      const orden = c.orden ? { col: columnaConsulta(cols, c.orden.columna), desc: c.orden.desc } : null
      const dir = orden?.desc ? 'DESC' : 'ASC'
      const condCursor = [], argsCursor = []
      if (c.despues) {
        const [rs] = await pool.query(`SELECT * FROM \`${tableId}\` WHERE id = ?`, [c.despues])
        if (!rs.length) throw error(400, 'El cursor no existe.')
        const cur = rs[0]
        const cmp = orden?.desc ? '<' : '>'
        if (orden) {
          condCursor.push(`(\`${orden.col}\` ${cmp} ? OR (\`${orden.col}\` = ? AND seq ${cmp} ?))`)
          argsCursor.push(cur[orden.col], cur[orden.col], cur.seq)
        } else {
          condCursor.push('seq > ?'); argsCursor.push(cur.seq)
        }
      }
      const where = [filtro, ...condCursor].join(' AND ')
      const ordenSql = orden ? `\`${orden.col}\` ${dir}, seq ${dir}` : 'seq ASC'
      const [rs] = await pool.query(`SELECT * FROM \`${tableId}\` WHERE ${where} ORDER BY ${ordenSql} LIMIT ?`, [...args, ...argsCursor, c.limite])
      return { total: Number(total), rows: rs.map((r) => filaDe(tableId, r)) }
    },
  }
}
