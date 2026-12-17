import { describe, it, expect } from 'vitest'
import { aplicarEvento, cargarTodasLasFilas, deFila } from './datos'
import type { Ingreso } from '../../shared/graficas'

const fila = (id: string, version: number, extra: Record<string, unknown> = {}) => ({
  $id: id, nombre: `PERSONA ${id}`, base_id: 'laredo', area_id: 'operaciones', empresa_id: 'tnir', puesto_id: 'operador', reclutador_id: 'r1',
  fecha_ingreso: '2026-03-02T00:00:00.000+00:00', tipo_movimiento: null, nota: '', anulado: false, motivo_anulacion: '', version, ...extra,
})

describe('deFila', () => {
  it('convierte una fila de Appwrite al modelo de la app', () => {
    const i = deFila(fila('a', 3, { tipo_movimiento: 'REPOSICION', nota: 'x', anulado: true, motivo_anulacion: 'dup' }))
    expect(i).toMatchObject({ id: 'a', version: 3, fecha_ingreso: '2026-03-02', tipo_movimiento: 'REPOSICION', anulado: true, motivo_anulacion: 'dup' })
  })
})

describe('aplicarEvento', () => {
  const base: Ingreso[] = [deFila(fila('a', 1)), deFila(fila('b', 1))]
  it('create agrega y no duplica', () => {
    expect(aplicarEvento(base, 'create', fila('c', 1)).map((o) => o.id)).toEqual(['a', 'b', 'c'])
    expect(aplicarEvento(base, 'create', fila('a', 1))).toHaveLength(2)
  })
  it('update con versión menor se ignora', () => {
    const lista = aplicarEvento(base, 'update', fila('a', 3, { nota: 'nuevo' }))
    expect(aplicarEvento(lista, 'update', fila('a', 2, { nota: 'viejo' })).find((o) => o.id === 'a')!.nota).toBe('nuevo')
  })
  it('update con la MISMA versión reemplaza (un guardado emite dos eventos con la misma versión: incremento y datos)', () => {
    const tras1 = aplicarEvento(base, 'update', fila('a', 2, { nota: '' }))
    expect(aplicarEvento(tras1, 'update', fila('a', 2, { nota: 'datos finales' })).find((o) => o.id === 'a')!.nota).toBe('datos finales')
  })
  it('update de un id desconocido lo agrega; delete lo quita', () => {
    expect(aplicarEvento(base, 'update', fila('z', 5)).map((o) => o.id)).toContain('z')
    expect(aplicarEvento(base, 'delete', fila('a', 1)).map((o) => o.id)).toEqual(['b'])
  })
})

describe('cargarTodasLasFilas', () => {
  it('pagina por cursor hasta agotar (250 filas, lote 100 → 3 llamadas)', async () => {
    const todas = Array.from({ length: 250 }, (_, i) => fila(`id${i}`, 1))
    const llamadas: (string | undefined)[] = []
    const listar = async (cursor?: string) => {
      llamadas.push(cursor)
      const ini = cursor ? todas.findIndex((f) => f.$id === cursor) + 1 : 0
      return { rows: todas.slice(ini, ini + 100) }
    }
    expect(await cargarTodasLasFilas(listar, 100)).toHaveLength(250)
    expect(llamadas).toEqual([undefined, 'id99', 'id199'])
  })
  it('lista vacía devuelve []', async () => { expect(await cargarTodasLasFilas(async () => ({ rows: [] }), 100)).toEqual([]) })
})
