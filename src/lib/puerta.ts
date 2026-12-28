// Cliente de la puerta propia (https://fng.proplastic.com.mx), que reemplaza al SDK de Appwrite.
// Mantiene la forma que usaba el sitio (account, tdb, Query) para cambiar lo menos posible.
import { API_URL } from './config'

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const memoria = new Map<string, string>()
const almacen: Almacen = typeof localStorage !== 'undefined'
  ? localStorage
  : { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => void memoria.set(k, v), removeItem: (k) => void memoria.delete(k) }

const CLAVE_TOKEN = 'fng.sesion'
let token: string | null = almacen.getItem(CLAVE_TOKEN)
function guardarToken(t: string | null) {
  token = t
  if (t) almacen.setItem(CLAVE_TOKEN, t); else almacen.removeItem(CLAVE_TOKEN)
}

/** Error con `code` HTTP (0 = sin conexión), como los del SDK de Appwrite. */
const falla = (code: number, mensaje = 'Error del servidor.') => Object.assign(new Error(mensaje), { code })

type Respuesta = { status: number; datos: any }
export async function pedir(ruta: string, { metodo = 'GET', cuerpo, con = token }: { metodo?: string; cuerpo?: unknown; con?: string | null } = {}): Promise<Respuesta> {
  let r: Response
  try {
    r = await fetch(API_URL + ruta, {
      method: metodo,
      headers: { ...(con ? { authorization: `Bearer ${con}` } : {}), ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    })
  } catch {
    throw falla(0, 'No se pudo conectar con el servidor.')
  }
  const texto = await r.text()
  let datos: any = null
  try { datos = texto ? JSON.parse(texto) : null } catch { datos = null }
  return { status: r.status, datos }
}
const exigir = ({ status, datos }: Respuesta, esperado = 200) => {
  if (status !== esperado) throw falla(status, datos?.mensaje)
  return datos
}

export const account = {
  get: async (): Promise<{ $id: string; email: string; name: string }> => exigir(await pedir('/sesion')),
  async createEmailPasswordSession({ email, password }: { email: string; password: string }): Promise<void> {
    guardarToken(exigir(await pedir('/sesion', { metodo: 'POST', cuerpo: { email, password }, con: null }), 201).token)
  },
  /** Cierra la sesión en el servidor (si se puede) y siempre la olvida aquí. */
  async deleteSession(_?: { sessionId: string }): Promise<void> {
    const t = token
    guardarToken(null)
    if (t) await pedir('/sesion', { metodo: 'DELETE', con: t }).catch(() => {})
  },
}

export const tdb = {
  async listRows({ tableId, queries = [] }: { tableId: string; queries?: string[] }): Promise<{ total: number; rows: Record<string, any>[] }> {
    const qs = queries.map((q) => `q=${encodeURIComponent(q)}`).join('&')
    return exigir(await pedir(`/filas/${tableId}${qs ? `?${qs}` : ''}`))
  },
  async getRow({ tableId, rowId }: { tableId: string; rowId: string }): Promise<Record<string, any>> {
    return exigir(await pedir(`/filas/${tableId}/${encodeURIComponent(rowId)}`))
  },
}

const q = (method: string, attribute?: string, values?: unknown[]) => JSON.stringify({ method, attribute, values })
export const Query = {
  limit: (n: number) => q('limit', undefined, [n]),
  cursorAfter: (id: string) => q('cursorAfter', undefined, [id]),
  orderDesc: (atributo: string) => q('orderDesc', atributo),
  equal: (atributo: string, valores: unknown[]) => q('equal', atributo, valores),
}

/** El punto de entrada único (`POST /api`). Sesión inválida → lanza code 401. */
export async function ejecutarModulo(cuerpo: Record<string, unknown>): Promise<Respuesta> {
  const r = await pedir('/api', { metodo: 'POST', cuerpo })
  if (r.status === 401) throw falla(401, r.datos?.mensaje)
  return r
}

export type Cambios = { hasta: string; ingresos: Record<string, any>[]; sueldos?: Record<string, any>[] }

/** Pregunta cada `cadaMs` qué ingresos y sueldos cambiaron (reemplaza el "en vivo" de Appwrite). Devuelve la función para detener. */
export function escucharCambios(alCambiar: (c: Cambios) => void, cadaMs = 15_000): () => void {
  let desde = new Date(Date.now() - 60_000).toISOString()
  let ocupado = false
  const id = setInterval(async () => {
    if (ocupado) return
    ocupado = true
    try {
      const r = await pedir(`/cambios?desde=${encodeURIComponent(desde)}`)
      if (r.status === 200) { desde = r.datos.hasta; alCambiar(r.datos) }
    } catch { /* sin conexión: se reintenta en la próxima vuelta */ } finally { ocupado = false }
  }, cadaMs)
  return () => clearInterval(id)
}
