import { readFileSync } from 'node:fs'
import mysql from 'mysql2/promise'

/** Pool de MySQL. Fechas como texto UTC (sin conversiones de zona) y utf8mb4. */
export function crearPool({ host = '127.0.0.1', port = 3306, user, password, database }) {
  return mysql.createPool({
    host, port: Number(port), user, password, database,
    connectionLimit: 5, dateStrings: true, timezone: 'Z', charset: 'utf8mb4', supportBigNumbers: true,
  })
}

/** Ejecuta `esquema.sql` (varias sentencias) sobre la base indicada. */
export async function crearEsquema({ host = '127.0.0.1', port = 3306, user, password, database }) {
  const sql = readFileSync(new URL('../esquema.sql', import.meta.url), 'utf8')
  const c = await mysql.createConnection({ host, port: Number(port), user, password, database, multipleStatements: true, charset: 'utf8mb4' })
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
