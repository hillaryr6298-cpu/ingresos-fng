import { readFileSync } from 'node:fs'
import mysql from 'mysql2/promise'

/**
 * Cómo llegar a MySQL. Con `socket` se usa el socket de Unix (lo normal en el servidor).
 * Por TCP solo a la misma máquina se permite pedir la llave RSA de caching_sha2_password: el tráfico no sale del equipo.
 */
function conexion({ host = '127.0.0.1', port = 3306, socket, user, password, database }) {
  const base = { user, password, database, charset: 'utf8mb4' }
  if (socket) return { ...base, socketPath: socket }
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host)
  return { ...base, host, port: Number(port), ...(local ? { allowPublicKeyRetrieval: true } : {}) }
}

/**
 * Pool de MySQL. Fechas como texto UTC (sin conversiones de zona) y utf8mb4.
 * Cada conexión trabaja en UTC: así CURRENT_TIMESTAMP (alta y cambio de cada fila) coincide con las fechas ISO de la app,
 * aunque el MySQL esté en otra zona (el de una PC en México, por ejemplo).
 */
export function crearPool(cfg) {
  const pool = mysql.createPool({ ...conexion(cfg), connectionLimit: 5, dateStrings: true, timezone: 'Z', supportBigNumbers: true })
  pool.pool.on('connection', (c) => c.query("SET time_zone = '+00:00'"))
  return pool
}

/** Ejecuta `esquema.sql` (varias sentencias) sobre la base indicada. */
export async function crearEsquema(cfg) {
  const sql = readFileSync(new URL('../esquema.sql', import.meta.url), 'utf8')
  const c = await mysql.createConnection({ ...conexion(cfg), multipleStatements: true })
  try { await c.query(sql) } finally { await c.end() }
}

/** UTC 'YYYY-MM-DD HH:MM:SS.mmm' desde cualquier fecha ISO. */
export function aMysql(valor) {
  if (valor == null) return null
  const d = new Date(valor)
  if (Number.isNaN(d.getTime())) throw Object.assign(new Error(`Fecha no válida: ${valor}`), { code: 400 })
  return d.toISOString().replace('T', ' ').replace('Z', '')
}

/** 'YYYY-MM-DD HH:MM:SS.mmm' (UTC) → 'YYYY-MM-DDTHH:MM:SS.mmm+00:00', como entregaba Appwrite. */
export function deMysql(valor) {
  if (valor == null) return null
  const [f, h = '00:00:00.000'] = String(valor).split(' ')
  const [hms, ms = '000'] = h.split('.')
  return `${f}T${hms}.${ms.padEnd(3, '0').slice(0, 3)}+00:00`
}
