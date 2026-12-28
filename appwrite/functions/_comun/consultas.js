// Ids y consultas con el mismo formato que usaba Appwrite, sin depender de su SDK.
// Las Functions arman consultas con `Query.*`; el adaptador de MySQL y el falso de pruebas las leen con `leerConsultas`.
import { randomBytes } from 'node:crypto'

export const ID = {
  /** 20 caracteres hex: marca de tiempo (como Appwrite) + azar. */
  unique() {
    const ahora = Date.now()
    const base = Math.floor(ahora / 1000).toString(16) + (ahora % 1000).toString(16).padStart(5, '0')
    return (base + randomBytes(8).toString('hex')).slice(0, 20)
  },
}

const q = (method, attribute, values) =>
  JSON.stringify({ method, attribute, values: values === undefined ? undefined : Array.isArray(values) ? values : [values] })

export const Query = {
  equal: (attribute, value) => q('equal', attribute, value),
  startsWith: (attribute, value) => q('startsWith', attribute, value),
  limit: (n) => q('limit', undefined, n),
  cursorAfter: (id) => q('cursorAfter', undefined, id),
  orderAsc: (attribute) => q('orderAsc', attribute),
  orderDesc: (attribute) => q('orderDesc', attribute),
}

const METODOS = new Set(['equal', 'startsWith', 'limit', 'cursorAfter', 'orderAsc', 'orderDesc'])

/** Convierte las consultas en { filtros, limite, despues, orden }. Lanza { code: 400 } si alguna no se entiende. */
export function leerConsultas(queries = []) {
  const r = { filtros: [], limite: 25, despues: null, orden: null }
  for (const texto of queries) {
    let c
    try { c = typeof texto === 'string' ? JSON.parse(texto) : texto } catch { c = null }
    if (!c || !METODOS.has(c.method)) throw Object.assign(new Error('Consulta no válida.'), { code: 400 })
    const v = c.values ?? []
    if (c.method === 'limit') r.limite = Math.max(1, Math.min(5000, Number(v[0]) || 25))
    else if (c.method === 'cursorAfter') r.despues = String(v[0] ?? '')
    else if (c.method === 'orderAsc' || c.method === 'orderDesc') r.orden = { columna: c.attribute, desc: c.method === 'orderDesc' }
    else r.filtros.push({ metodo: c.method, columna: c.attribute, valores: v })
  }
  return r
}
