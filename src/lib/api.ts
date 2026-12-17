import type { ErrorValidacion } from '../../shared/dominio'
import { ExecutionMethod, functions } from './appwrite'
import { FUNCTION_ID } from './config'

export type RespuestaApi<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; status: number; mensaje: string; errores: ErrorValidacion[]; actual?: any }

/** Llama a la Function única. Nunca lanza por errores de negocio: devuelve ok:false. */
export async function ejecutar<T = Record<string, unknown>>(modulo: string, cuerpo: Record<string, unknown>): Promise<RespuestaApi<T>> {
  if (import.meta.env.VITE_DEMO === '1') return (await import('./demo')).ejecutarDemo(modulo, cuerpo) as unknown as RespuestaApi<T>
  try {
    const e = await functions.createExecution({
      functionId: FUNCTION_ID, body: JSON.stringify({ modulo, ...cuerpo }), async: false,
      xpath: '/', method: ExecutionMethod.POST, headers: { 'content-type': 'application/json' },
    })
    const body = JSON.parse(e.responseBody || '{}')
    if (e.responseStatusCode >= 400 || body.ok === false)
      return { ok: false, status: e.responseStatusCode, mensaje: body.mensaje ?? 'Error del servidor.', errores: body.errores ?? [], actual: body.actual }
    return body
  } catch (e) {
    const code = (e as { code?: number })?.code
    return { ok: false, status: code ?? 0, mensaje: code === 401 ? 'Su sesión expiró. Inicie sesión de nuevo.' : 'No se pudo conectar con el servidor.', errores: [] }
  }
}
