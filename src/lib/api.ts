import type { ErrorValidacion } from '../../shared/dominio'
import { ejecutarModulo } from './puerta'

export type RespuestaApi<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; status: number; mensaje: string; errores: ErrorValidacion[]; actual?: any }

/** Llama a la Function única. Nunca lanza por errores de negocio: devuelve ok:false. */
export async function ejecutar<T = Record<string, unknown>>(modulo: string, cuerpo: Record<string, unknown>): Promise<RespuestaApi<T>> {
  if (import.meta.env.VITE_DEMO === '1') return (await import('./demo')).ejecutarDemo(modulo, cuerpo) as unknown as RespuestaApi<T>
  try {
    const { status, datos } = await ejecutarModulo({ modulo, ...cuerpo })
    const body = datos ?? {}
    if (status >= 400 || body.ok === false)
      return { ok: false, status, mensaje: body.mensaje ?? 'Error del servidor.', errores: body.errores ?? [], actual: body.actual }
    return body
  } catch (e) {
    const code = (e as { code?: number })?.code
    return { ok: false, status: code ?? 0, mensaje: code === 401 ? 'Su sesión expiró. Inicie sesión de nuevo.' : 'No se pudo conectar con el servidor.', errores: [] }
  }
}
