import { signal } from '@preact/signals'

/** Ingreso abierto en el panel lateral. undefined = cerrado; null = alta nueva. */
export const ingresoAbierto = signal<string | null | undefined>(undefined)
export const abrirIngreso = (id: string | null) => (ingresoAbierto.value = id)
