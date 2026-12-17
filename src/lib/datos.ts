import type { Ingreso } from '../../shared/graficas'

export type Sueldo = { monto: number; tipo: 'DIARIO' | 'MENSUAL' }
export type Catalogo = { id: string; nombre: string; alias: string[]; activo: boolean }
export type Perfil = { id: string; nombre: string; rol: string; activo: boolean; email: string }

export function deFila(f: Record<string, any>): Ingreso {
  return {
    id: f.$id, version: f.version, anulado: !!f.anulado, motivo_anulacion: f.motivo_anulacion ?? '',
    nombre: f.nombre, base_id: f.base_id, area_id: f.area_id, empresa_id: f.empresa_id, puesto_id: f.puesto_id, reclutador_id: f.reclutador_id,
    fecha_ingreso: String(f.fecha_ingreso).slice(0, 10), tipo_movimiento: f.tipo_movimiento ?? null, nota: f.nota ?? '',
  }
}

/** Aplica un evento Realtime. Versión menor se ignora; igual se REEMPLAZA (un guardado emite dos eventos con la misma versión). */
export function aplicarEvento(lista: Ingreso[], tipo: 'create' | 'update' | 'delete', fila: Record<string, any>): Ingreso[] {
  if (tipo === 'delete') return lista.filter((o) => o.id !== fila.$id)
  const nuevo = deFila(fila)
  const i = lista.findIndex((o) => o.id === nuevo.id)
  if (i < 0) return [...lista, nuevo]
  if (nuevo.version < lista[i].version) return lista
  const copia = lista.slice()
  copia[i] = nuevo
  return copia
}

/** Pagina por cursor hasta agotar los resultados. */
export async function cargarTodasLasFilas(listar: (cursor?: string) => Promise<{ rows: Record<string, any>[] }>, lote = 100): Promise<Record<string, any>[]> {
  const todas: Record<string, any>[] = []
  let cursor: string | undefined
  for (;;) {
    const { rows } = await listar(cursor)
    todas.push(...rows)
    if (rows.length < lote) return todas
    cursor = rows[rows.length - 1].$id
  }
}
