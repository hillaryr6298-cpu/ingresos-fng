// Arrancar la base desde cero: catálogos iniciales y la primera cuenta de administrador.
import { etiquetaDeRol, validarPassword } from '../../shared/dominio.ts'
import { claveCatalogo } from '../../shared/importacion.ts'
import { crearTdb } from './tdb.js'

const error = (code, mensaje) => Object.assign(new Error(mensaje), { code })

/** Los mismos valores (y alias de las variantes del Excel 2026) con los que arrancó Appwrite. */
export const SEMILLA = {
  empresas: [['FNG'], ['TNIR'], ['TERRENAL'], ['PLAGECO']],
  areas: [['ADMINISTRACION', ['ADMINISTACION', 'ADMONISTRACION']], ['OPERACIONES', ['OPERACION']]],
  bases: [['LAREDO'], ['CARDENAS'], ['CORPORATIVO'], ['PUEBLA'], ['SAN LUIS', ['SLP']], ['NAUCALPAN', ['NAUCALPAL']], ['ALTAMIRA'], ['MINATITLAN'],
    ['TIJUANA'], ['CUAUHTEMOC', ['CUATHEMOC']], ['TEX'], ['TOLUCA'], ['MOCTEZUMA'], ['PARAISO'], ['PESQUERIA'], ['MONTERREY'], ['ITALIKA-TOLUCA']],
}

/** Mismo id que les dio Appwrite, así al juntar las bases coinciden solos. */
export const idCatalogo = (nombre) => claveCatalogo(nombre).toLowerCase().replace(/\s+/g, '-')

/** Carga los catálogos iniciales que falten. Se puede repetir. */
export async function sembrarCatalogos(pool) {
  let nuevos = 0
  for (const [tabla, items] of Object.entries(SEMILLA))
    for (const [nombre, alias = []] of items) {
      const [r] = await pool.query(`INSERT IGNORE INTO \`${tabla}\` (id, nombre, alias, activo) VALUES (?, ?, ?, 1)`, [idCatalogo(nombre), nombre, JSON.stringify(alias)])
      nuevos += r.affectedRows
    }
  return { nuevos }
}

/** Crea una cuenta de administrador lista para usarse (sin cambio de contraseña obligatorio). */
export async function crearAdmin(pool, acceso, { email, nombre, password }) {
  const e = String(email ?? '').trim().toLowerCase()
  const n = String(nombre ?? '').trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw error(400, 'Correo no válido.')
  if (!n) throw error(400, 'Falta el nombre.')
  const m = validarPassword(password)
  if (m) throw error(400, m)
  const u = await acceso.users.create({ userId: 'unique()', email: e, password, name: n })
  try {
    await acceso.users.updateLabels({ userId: u.$id, labels: [etiquetaDeRol('admin')] })
    await crearTdb(pool).createRow({ tableId: 'perfiles', rowId: u.$id, data: { nombre: n, rol: 'admin', activo: true, email: e, debe_cambiar: false } })
  } catch (x) {
    await acceso.users.delete({ userId: u.$id }).catch(() => {})
    throw x
  }
  return { id: u.$id }
}
