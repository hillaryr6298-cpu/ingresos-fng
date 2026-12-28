// Usuarios, contraseñas y sesiones (lo que antes hacía Appwrite).
// `users` tiene la misma interfaz que usaban las Functions (create, updatePassword, deleteSessions…).
// Los errores de política llevan en el mensaje las palabras que traduce `errorPolitica` (exposed, personal).
import { createHash, randomBytes } from 'node:crypto'
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2'
import { aMysql } from './bd.js'

const DIA = 24 * 3600 * 1000
export const DURACION_SESION = 365 * DIA
export const MAX_SESIONES = 3
const VENTANA_INTENTOS = 15 * 60 * 1000
const MAX_FALLOS_CORREO = 10
const MAX_FALLOS_IP = 30

const error = (code, mensaje) => Object.assign(new Error(mensaje), { code })
const sha256 = (t) => createHash('sha256').update(t).digest('hex')
const sinAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const correo = (e) => String(e ?? '').trim().toLowerCase()

/** ¿La contraseña contiene el id, el correo, la parte antes de @ o el nombre? */
function tieneDatosPersonales(password, { userId, email, name }) {
  const p = sinAcentos(password)
  const e = correo(email)
  const piezas = [userId, e, e.split('@')[0], sinAcentos(name).replace(/\s+/g, ''), ...sinAcentos(name).split(/\s+/)]
  return piezas.some((x) => x && String(x).length >= 4 && p.includes(sinAcentos(x)))
}

export function crearAcceso(pool, { fetch = globalThis.fetch, ahora = () => new Date() } = {}) {
  const ya = () => aMysql(ahora())

  /** Consulta anónima por prefijo (k-anonimato): solo viajan 5 caracteres del SHA-1. Sin respuesta → se permite. */
  async function filtrada(password) {
    const h = createHash('sha1').update(password).digest('hex').toUpperCase()
    try {
      const r = await fetch(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { signal: AbortSignal.timeout(4000), headers: { 'Add-Padding': 'true' } })
      if (!r.ok) return false
      const texto = await r.text()
      return texto.split(/\r?\n/).some((l) => { const [suf, n] = l.split(':'); return suf === h.slice(5) && Number(n) > 0 })
    } catch { return false }
  }

  async function politica(password, datos) {
    if (tieneDatosPersonales(password, datos)) throw error(400, 'Password must not include personal data.')
    if (await filtrada(password)) throw error(400, 'Password has been exposed in a data breach.')
  }

  async function usuarioPorId(id) {
    const [rs] = await pool.query('SELECT * FROM usuarios WHERE id = ?', [id])
    if (!rs.length) throw error(404, 'Usuario no encontrado.')
    return rs[0]
  }
  async function usuarioPorCorreo(email) {
    const [rs] = await pool.query('SELECT * FROM usuarios WHERE email = ?', [correo(email)])
    return rs[0] ?? null
  }
  async function confirma(u, password) {
    if (!u || typeof password !== 'string' || !password) return false
    if (!['argon2', 'argon2id'].includes(u.algoritmo)) return false
    try { return await argonVerify(u.hash, password) } catch { return false }
  }
  const nuevoHash = (password) => argonHash(password)

  const users = {
    async create({ userId, email, password, name }) {
      const id = !userId || userId === 'unique()' ? randomBytes(10).toString('hex') : userId
      const e = correo(email)
      await politica(password, { userId: id, email: e, name })
      try {
        await pool.query('INSERT INTO usuarios (id, email, nombre, hash, algoritmo, estado, etiquetas) VALUES (?, ?, ?, ?, ?, 1, ?)',
          [id, e, String(name ?? '').trim(), await nuevoHash(password), 'argon2', '[]'])
      } catch (x) {
        if (x?.errno === 1062) throw error(409, 'A user with the same id, email, or phone already exists.')
        throw x
      }
      return { $id: id, email: e, name: String(name ?? '').trim() }
    },
    async updateLabels({ userId, labels }) {
      await usuarioPorId(userId)
      await pool.query('UPDATE usuarios SET etiquetas = ? WHERE id = ?', [JSON.stringify(labels ?? []), userId])
    },
    async updateStatus({ userId, status }) {
      await usuarioPorId(userId)
      await pool.query('UPDATE usuarios SET estado = ? WHERE id = ?', [status ? 1 : 0, userId])
    },
    async updatePassword({ userId, password }) {
      const u = await usuarioPorId(userId)
      await politica(password, { userId, email: u.email, name: u.nombre })
      await pool.query("UPDATE usuarios SET hash = ?, algoritmo = 'argon2', hash_opciones = NULL WHERE id = ?", [await nuevoHash(password), userId])
    },
    async updateEmail({ userId, email }) {
      await usuarioPorId(userId)
      try {
        await pool.query('UPDATE usuarios SET email = ? WHERE id = ?', [correo(email), userId])
      } catch (x) {
        if (x?.errno === 1062) throw error(409, 'A user with the same email already exists.')
        throw x
      }
    },
    async deleteSessions({ userId }) {
      await pool.query('DELETE FROM sesiones WHERE usuario_id = ?', [userId])
    },
    async delete({ userId }) {
      await pool.query('DELETE FROM sesiones WHERE usuario_id = ?', [userId])
      await pool.query('DELETE FROM usuarios WHERE id = ?', [userId])
    },
  }

  async function fallos(clave) {
    const desde = aMysql(new Date(ahora().getTime() - VENTANA_INTENTOS))
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM intentos WHERE clave = ? AND momento > ?', [clave, desde])
    return Number(n)
  }

  async function iniciarSesion({ email, password, ip }) {
    const e = correo(email)
    const kCorreo = `correo:${e}`, kIp = `ip:${ip ?? ''}`
    if ((await fallos(kCorreo)) >= MAX_FALLOS_CORREO || (await fallos(kIp)) >= MAX_FALLOS_IP)
      throw error(429, 'Demasiados intentos. Espere unos minutos e intente de nuevo.')
    const u = await usuarioPorCorreo(e)
    if (!u || !u.estado || !(await confirma(u, password))) {
      await pool.query('INSERT INTO intentos (clave, momento) VALUES (?, ?), (?, ?)', [kCorreo, ya(), kIp, ya()])
      throw error(401, 'Correo o contraseña incorrectos.')
    }
    const token = randomBytes(32).toString('base64url')
    const t = ahora()
    await pool.query('INSERT INTO sesiones (token_hash, usuario_id, creada, ultimo_uso, expira, ip) VALUES (?, ?, ?, ?, ?, ?)',
      [sha256(token), u.id, aMysql(t), aMysql(t), aMysql(new Date(t.getTime() + DURACION_SESION)), ip ?? null])
    // Solo las MAX_SESIONES más recientes siguen vivas.
    const [viejas] = await pool.query('SELECT token_hash FROM sesiones WHERE usuario_id = ? ORDER BY creada DESC, token_hash LIMIT 1000 OFFSET ?', [u.id, MAX_SESIONES])
    if (viejas.length) await pool.query('DELETE FROM sesiones WHERE token_hash IN (?)', [viejas.map((v) => v.token_hash)])
    await pool.query('DELETE FROM intentos WHERE momento < ?', [aMysql(new Date(t.getTime() - DIA))])
    return { token, usuarioId: u.id }
  }

  /** Id del usuario dueño del token, o null si no existe, venció o el usuario está desactivado. */
  async function validarToken(token) {
    if (typeof token !== 'string' || token.length < 20) return null
    const [rs] = await pool.query(
      'SELECT s.usuario_id, s.ultimo_uso FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND s.expira > ? AND u.estado = 1',
      [sha256(token), ya()])
    if (!rs.length) return null
    if (ahora().getTime() - new Date(`${rs[0].ultimo_uso.replace(' ', 'T')}Z`).getTime() > 60_000)
      await pool.query('UPDATE sesiones SET ultimo_uso = ? WHERE token_hash = ?', [ya(), sha256(token)])
    return rs[0].usuario_id
  }

  async function cerrarSesion(token) {
    if (typeof token === 'string') await pool.query('DELETE FROM sesiones WHERE token_hash = ?', [sha256(token)])
  }

  async function verificarPassword(email, password) {
    const u = await usuarioPorCorreo(email)
    return !!u && !!u.estado && (await confirma(u, password))
  }

  return { users, iniciarSesion, validarToken, cerrarSesion, verificarPassword }
}
