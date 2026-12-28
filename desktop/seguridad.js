import { normalize, resolve, sep } from 'node:path'

/** Mismo esquema (https o app) y mismo host que algún origen permitido, sin usuario ni contraseña en la URL. Todo lo demás se abre fuera de la app. */
export function esUrlPermitida(url, origenesPermitidos) {
  let u
  try { u = new URL(url) } catch { return false }
  if (!['https:', 'app:'].includes(u.protocol) || u.username || u.password) return false
  // Para esquemas propios (app:) `origin` vale "null": se comparan esquema y host por separado.
  return origenesPermitidos.some((o) => { try { const p = new URL(o); return p.protocol === u.protocol && p.host === u.host } catch { return false } })
}

/**
 * Archivo de las pantallas empaquetadas que corresponde a una URL `app://ingresos/...`, o null.
 * Nunca sale de `raiz` (ni con `..` ni con barras codificadas). La raíz y lo que no tiene extensión van a index.html.
 */
export function archivoDelSitio(raiz, url, host = 'ingresos') {
  let u
  try { u = new URL(url) } catch { return null }
  if (u.protocol !== 'app:' || u.host !== host) return null
  let ruta
  try { ruta = decodeURIComponent(u.pathname) } catch { return null }
  if (ruta.includes('\0') || ruta.includes('\\')) return null
  if (ruta === '/' || !/\.[a-z0-9]+$/i.test(ruta)) ruta = '/index.html'
  const base = resolve(raiz)
  const destino = resolve(base, '.' + normalize(ruta))
  return destino.startsWith(base + sep) ? destino : null
}
