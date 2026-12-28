// Carga en MySQL lo exportado de Appwrite. Conserva ids y fechas de alta/cambio; se puede repetir sin duplicar.
import { aMysql } from './bd.js'
import { columnasParaGuardar } from './tdb.js'

export const ORDEN = ['bases', 'areas', 'empresas', 'puestos', 'reclutadores', 'perfiles', 'ingresos', 'sueldos', 'auditoria']

async function upsert(pool, tabla, columnas) {
  const nombres = Object.keys(columnas)
  const sql = `INSERT INTO \`${tabla}\` (${nombres.map((n) => `\`${n}\``).join(', ')}) VALUES (${nombres.map(() => '?').join(', ')})`
    + ` ON DUPLICATE KEY UPDATE ${nombres.filter((n) => n !== 'id').map((n) => `\`${n}\` = VALUES(\`${n}\`)`).join(', ')}`
  await pool.query(sql, Object.values(columnas))
}

/**
 * @param datos lo que produce migracion/exportar-appwrite.mjs
 * @returns resumen por tabla { leidas, enBase } y de usuarios { leidos, conContrasena, sinContrasena: [correos] }
 */
export async function importar(pool, datos, { soloContar = false } = {}) {
  const resumen = { tablas: {}, usuarios: {} }
  for (const t of ORDEN) {
    const filas = datos.tablas?.[t] ?? []
    // Revisar todas antes de escribir: una columna desconocida detiene todo sin dejar la mitad.
    const preparadas = filas.map((f) => ({ id: f.$id, ...columnasParaGuardar(t, f), creado: aMysql(f.$createdAt) ?? aMysql(new Date()), actualizado: aMysql(f.$updatedAt) ?? aMysql(new Date()) }))
    if (!soloContar) for (const p of preparadas) await upsert(pool, t, p)
    const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM \`${t}\``)
    resumen.tablas[t] = { leidas: filas.length, enBase: Number(n) }
  }
  const usuarios = datos.usuarios ?? []
  const sinContrasena = []
  for (const u of usuarios) {
    const algoritmo = u.password && u.hash ? (u.hash === 'argon2' ? 'argon2' : u.hash) : 'ninguno'
    if (algoritmo !== 'argon2') sinContrasena.push(u.email)
    if (soloContar) continue
    await upsert(pool, 'usuarios', {
      id: u.$id, email: String(u.email).trim().toLowerCase(), nombre: u.name ?? '', hash: u.password ?? '', algoritmo,
      hash_opciones: u.hashOptions ? JSON.stringify(u.hashOptions) : null, estado: u.status ? 1 : 0, etiquetas: JSON.stringify(u.labels ?? []),
      creado: aMysql(u.$createdAt) ?? aMysql(new Date()), actualizado: aMysql(u.$updatedAt) ?? aMysql(new Date()),
    })
  }
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM usuarios')
  resumen.usuarios = { leidos: usuarios.length, enBase: Number(n), sinContrasena }
  return resumen
}
