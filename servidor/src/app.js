// Servidor HTTP de Ingresos FNG. Rutas:
//   POST /sesion  GET /sesion  DELETE /sesion     acceso con token (Authorization: Bearer)
//   POST /api                                      el punto de entrada único de siempre ({ modulo, ... })
//   GET  /filas/:tabla[/:id]?q=<consulta>          lecturas con los permisos por rol de antes
//   GET  /cambios?desde=<ISO>                      ingresos y sueldos modificados (reemplaza el "en vivo")
//   GET  /salud
import { manejar as api } from '../../appwrite/functions/api/src/main.js'
import { puedeVerSueldos } from '../../shared/dominio.ts'
import { aMysql } from './bd.js'
import { crearTdb, filaDe } from './tdb.js'

const MAX_CUERPO = 2 * 1024 * 1024
const CATALOGOS = ['bases', 'areas', 'empresas', 'puestos', 'reclutadores']
/** Quién puede leer cada tabla (lo que antes eran los permisos de tabla de Appwrite). */
const LECTURA = {
  ...Object.fromEntries(CATALOGOS.map((c) => [c, () => true])),
  ingresos: () => true, perfiles: () => true, sueldos: puedeVerSueldos, auditoria: (rol) => rol === 'admin',
}

export function crearApp({ pool, acceso, origenes = [], ahora = () => new Date(), registrar = console.error }) {
  const tdb = crearTdb(pool)

  const enviar = (res, status, cuerpo, cabeceras = {}) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...cabeceras })
    res.end(cuerpo === undefined ? '' : JSON.stringify(cuerpo))
  }
  const fallo = (res, status, mensaje) => enviar(res, status, { ok: false, status, mensaje, errores: [{ campo: '', mensaje }] })

  function cors(req, res) {
    const origen = req.headers.origin
    if (origen && origenes.includes(origen)) {
      res.setHeader('access-control-allow-origin', origen)
      res.setHeader('vary', 'Origin')
    }
  }

  function ipDe(req) {
    const directo = req.socket.remoteAddress ?? ''
    const local = directo === '127.0.0.1' || directo === '::1' || directo === '::ffff:127.0.0.1'
    if (local) return String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? directo).split(',')[0].trim()
    return directo
  }

  async function leerCuerpo(req) {
    let total = 0
    const partes = []
    // Si se pasa del máximo se sigue leyendo sin guardar (hasta 10 veces el máximo) para poder contestar 413 limpio.
    for await (const p of req) {
      total += p.length
      if (total > MAX_CUERPO * 10) { req.destroy(); break }
      if (total <= MAX_CUERPO) partes.push(p)
    }
    if (total > MAX_CUERPO) throw Object.assign(new Error('Cuerpo demasiado grande.'), { code: 413 })
    if (!total) return {}
    try { return JSON.parse(Buffer.concat(partes).toString('utf8')) } catch { throw Object.assign(new Error('JSON no válido.'), { code: 400 }) }
  }

  const tokenDe = (req) => /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1]?.trim()

  /** Usuario + perfil activos detrás del token, o null. */
  async function quien(req) {
    const uid = await acceso.validarToken(tokenDe(req))
    if (!uid) return null
    try { return { uid, perfil: await tdb.getRow({ tableId: 'perfiles', rowId: uid }) } } catch { return { uid, perfil: null } }
  }

  async function rutas(req, res, url) {
    const { pathname } = url
    const m = req.method

    if (pathname === '/salud' && m === 'GET') {
      await pool.query('SELECT 1')
      return enviar(res, 200, { ok: true })
    }

    if (pathname === '/sesion') {
      if (m === 'POST') {
        const { email, password } = await leerCuerpo(req)
        try {
          const { token } = await acceso.iniciarSesion({ email, password, ip: ipDe(req) })
          return enviar(res, 201, { ok: true, token })
        } catch (e) {
          if (e.code === 401 || e.code === 429) return fallo(res, e.code, e.message)
          throw e
        }
      }
      if (m === 'GET') {
        const uid = await acceso.validarToken(tokenDe(req))
        if (!uid) return fallo(res, 401, 'Sesión requerida.')
        const [rs] = await pool.query('SELECT id, email, nombre FROM usuarios WHERE id = ?', [uid])
        return enviar(res, 200, { $id: rs[0].id, email: rs[0].email, name: rs[0].nombre })
      }
      if (m === 'DELETE') {
        await acceso.cerrarSesion(tokenDe(req))
        return enviar(res, 200, { ok: true })
      }
    }

    if (pathname === '/api' && m === 'POST') {
      const cuerpo = await leerCuerpo(req)
      const uid = await acceso.validarToken(tokenDe(req))
      if (!uid) return fallo(res, 401, 'Sesión requerida.')
      const r = await api({ tdb, users: acceso.users, ahora: ahora(), uid, cuerpo, verificarPassword: acceso.verificarPassword })
      return enviar(res, r.status, r.body)
    }

    const filas = /^\/filas\/([a-z_]+)(?:\/([^/]+))?$/.exec(pathname)
    if (filas && m === 'GET') {
      const [, tabla, id] = filas
      const yo = await quien(req)
      if (!yo) return fallo(res, 401, 'Sesión requerida.')
      if (!yo.perfil?.activo) return fallo(res, 403, 'Usuario sin acceso.')
      if (!Object.hasOwn(LECTURA, tabla)) return fallo(res, 404, 'Tabla no encontrada.')
      if (!LECTURA[tabla](yo.perfil.rol)) return fallo(res, 403, 'Sin permiso para leer esa información.')
      try {
        if (id) {
          let rowId
          try { rowId = decodeURIComponent(id) } catch { return fallo(res, 400, 'Id no válido.') }
          return enviar(res, 200, await tdb.getRow({ tableId: tabla, rowId }))
        }
        return enviar(res, 200, await tdb.listRows({ tableId: tabla, queries: url.searchParams.getAll('q') }))
      } catch (e) {
        if (e.code === 404 || e.code === 400) return fallo(res, e.code, e.message)
        throw e
      }
    }

    if (pathname === '/cambios' && m === 'GET') {
      const yo = await quien(req)
      if (!yo) return fallo(res, 401, 'Sesión requerida.')
      if (!yo.perfil?.activo) return fallo(res, 403, 'Usuario sin acceso.')
      const desde = url.searchParams.get('desde')
      let corte
      try { corte = aMysql(desde) } catch { return fallo(res, 400, 'Fecha "desde" no válida.') }
      if (!corte) return fallo(res, 400, 'Falta "desde".')
      // Se devuelve un poco de traslape (2 s) para no perder cambios que caen en el mismo instante; repetir uno no hace daño.
      const hasta = new Date(ahora().getTime() - 2000).toISOString()
      const [ings] = await pool.query('SELECT * FROM ingresos WHERE actualizado >= ? ORDER BY actualizado LIMIT 5000', [corte])
      const salida = { ok: true, hasta, ingresos: ings.map((r) => filaDe('ingresos', r)) }
      if (puedeVerSueldos(yo.perfil.rol)) {
        const [ss] = await pool.query('SELECT * FROM sueldos WHERE actualizado >= ? ORDER BY actualizado LIMIT 5000', [corte])
        salida.sueldos = ss.map((r) => filaDe('sueldos', r))
      }
      return enviar(res, 200, salida)
    }

    return fallo(res, 404, 'Ruta no encontrada.')
  }

  return async function manejador(req, res) {
    cors(req, res)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-max-age': '600',
      })
      return res.end()
    }
    try {
      const url = new URL(req.url ?? '/', 'http://local')
      await rutas(req, res, url)
    } catch (e) {
      if (e?.code === 413 || e?.code === 400) return fallo(res, e.code, e.message)
      registrar(String(e?.stack ?? e))
      if (!res.headersSent) fallo(res, 500, 'Error interno.')
      else res.end()
    }
  }
}
