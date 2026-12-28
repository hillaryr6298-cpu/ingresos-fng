import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Llamada = { url: string; init: RequestInit }
let llamadas: Llamada[]
let respuestas: Array<{ status: number; cuerpo?: unknown } | 'red'>

beforeEach(() => {
  vi.resetModules()
  llamadas = []
  respuestas = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    llamadas.push({ url, init })
    const r = respuestas.shift() ?? { status: 200, cuerpo: {} }
    if (r === 'red') throw new TypeError('fetch failed')
    return { status: r.status, text: async () => (r.cuerpo === undefined ? '' : JSON.stringify(r.cuerpo)) }
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const cargar = () => import('./puerta')
const cabeceras = (i: number) => llamadas[i].init.headers as Record<string, string>

describe('puerta', () => {
  it('inicia sesión, guarda el token y lo manda en las siguientes peticiones', async () => {
    const p = await cargar()
    respuestas.push({ status: 201, cuerpo: { ok: true, token: 'tok-123' } }, { status: 200, cuerpo: { $id: 'u1', email: 'a@b.mx', name: 'Ana' } })
    await p.account.createEmailPasswordSession({ email: 'a@b.mx', password: 'x' })
    expect(cabeceras(0).authorization).toBeUndefined()
    expect(await p.account.get()).toEqual({ $id: 'u1', email: 'a@b.mx', name: 'Ana' })
    expect(llamadas[1].url).toBe('https://fng.proplastic.com.mx/sesion')
    expect(cabeceras(1).authorization).toBe('Bearer tok-123')
  })

  it('errores con code: 401 sesión inválida, 429 límite, 0 sin conexión', async () => {
    const p = await cargar()
    respuestas.push({ status: 401, cuerpo: { mensaje: 'Sesión requerida.' } }, { status: 429, cuerpo: { mensaje: 'Demasiados' } }, 'red')
    await expect(p.account.get()).rejects.toMatchObject({ code: 401 })
    await expect(p.account.createEmailPasswordSession({ email: 'a', password: 'b' })).rejects.toMatchObject({ code: 429 })
    await expect(p.tdb.listRows({ tableId: 'ingresos' })).rejects.toMatchObject({ code: 0 })
  })

  it('cerrar sesión olvida el token aunque el servidor no conteste', async () => {
    const p = await cargar()
    respuestas.push({ status: 201, cuerpo: { token: 'tok-9' } }, 'red', { status: 401 })
    await p.account.createEmailPasswordSession({ email: 'a', password: 'b' })
    await p.account.deleteSession({ sessionId: 'current' })
    await expect(p.account.get()).rejects.toMatchObject({ code: 401 })
    expect(cabeceras(2).authorization).toBeUndefined()
  })

  it('listRows manda las consultas como q=; getRow codifica el id', async () => {
    const p = await cargar()
    respuestas.push({ status: 200, cuerpo: { total: 0, rows: [] } }, { status: 200, cuerpo: { $id: 'a b' } })
    await p.tdb.listRows({ tableId: 'auditoria', queries: [p.Query.orderDesc('ts'), p.Query.limit(100)] })
    const url = new URL(llamadas[0].url)
    expect(url.pathname).toBe('/filas/auditoria')
    expect(url.searchParams.getAll('q').map((x) => JSON.parse(x))).toEqual([{ method: 'orderDesc', attribute: 'ts' }, { method: 'limit', values: [100] }])
    await p.tdb.getRow({ tableId: 'perfiles', rowId: 'a b' })
    expect(llamadas[1].url).toBe('https://fng.proplastic.com.mx/filas/perfiles/a%20b')
  })

  it('ejecutarModulo devuelve el estado y lanza 401 si la sesión no sirve', async () => {
    const p = await cargar()
    respuestas.push({ status: 409, cuerpo: { ok: false, mensaje: 'El registro cambió.' } }, { status: 401, cuerpo: { mensaje: 'Sesión requerida.' } })
    expect(await p.ejecutarModulo({ modulo: 'ingresos' })).toEqual({ status: 409, datos: { ok: false, mensaje: 'El registro cambió.' } })
    expect(JSON.parse(String(llamadas[0].init.body))).toEqual({ modulo: 'ingresos' })
    await expect(p.ejecutarModulo({ modulo: 'ingresos' })).rejects.toMatchObject({ code: 401 })
  })

  it('escucharCambios avanza "desde" con lo que dice el servidor y sobrevive a la red caída', async () => {
    vi.useFakeTimers()
    const p = await cargar()
    const vistos: unknown[] = []
    respuestas.push({ status: 200, cuerpo: { hasta: '2026-12-28T10:00:00.000Z', ingresos: [{ $id: 'i1' }] } }, 'red', { status: 200, cuerpo: { hasta: '2026-12-28T10:00:30.000Z', ingresos: [] } })
    const parar = p.escucharCambios((c) => vistos.push(c), 1000)
    await vi.advanceTimersByTimeAsync(3000)
    parar()
    expect(vistos).toHaveLength(2)
    expect(new URL(llamadas[2].url).searchParams.get('desde')).toBe('2026-12-28T10:00:00.000Z')
    await vi.advanceTimersByTimeAsync(3000)
    expect(llamadas).toHaveLength(3)
  })
})
