import { signal } from '@preact/signals'
import { puedeVerSueldos } from '../../shared/dominio'
import type { Ingreso } from '../../shared/graficas'
import { client, Query, tabla, tdb } from './appwrite'
import { sesion } from './auth'
import { DB_ID } from './config'
import { aplicarEvento, cargarTodasLasFilas, deFila, type Catalogo, type Perfil, type Sueldo } from './datos'

export const CATALOGOS = ['bases', 'areas', 'empresas', 'puestos', 'reclutadores'] as const
export type NombreCatalogo = (typeof CATALOGOS)[number]
const vacios = (): Record<NombreCatalogo, Catalogo[]> => ({ bases: [], areas: [], empresas: [], puestos: [], reclutadores: [] })

export const ingresos = signal<Ingreso[]>([])
export const sueldos = signal<Record<string, Sueldo>>({})
export const catalogos = signal<Record<NombreCatalogo, Catalogo[]>>(vacios())
export const perfiles = signal<Perfil[]>([])
export const cargando = signal(true)
export const errorCarga = signal('')

const LOTE = 100
const listar = (nombre: string) => (cursor?: string) =>
  tdb.listRows({ databaseId: DB_ID, tableId: tabla(nombre), queries: [Query.limit(LOTE), ...(cursor ? [Query.cursorAfter(cursor)] : [])] })

const aCatalogo = (r: Record<string, any>): Catalogo => ({ id: r.$id, nombre: r.nombre, alias: r.alias ?? [], activo: !!r.activo })
const porNombre = (a: Catalogo, b: Catalogo) => a.nombre.localeCompare(b.nombre, 'es')

export async function cargarTodo(): Promise<void> {
  if (import.meta.env.VITE_DEMO === '1') {
    const d = (await import('./demo')).datosDemo()
    ingresos.value = d.ingresos; sueldos.value = d.sueldos; catalogos.value = d.catalogos; perfiles.value = d.perfiles; cargando.value = false
    return
  }
  try {
    const verSueldos = !!sesion.value && puedeVerSueldos(sesion.value.rol)
    const [ings, ps, ...cats] = await Promise.all([
      cargarTodasLasFilas(listar('ingresos'), LOTE), cargarTodasLasFilas(listar('perfiles'), LOTE), ...CATALOGOS.map((c) => cargarTodasLasFilas(listar(c), LOTE)),
    ])
    ingresos.value = ings.map(deFila)
    perfiles.value = ps.map((p) => ({ id: p.$id, nombre: p.nombre, rol: p.rol, activo: p.activo, email: p.email }))
    catalogos.value = Object.fromEntries(CATALOGOS.map((c, i) => [c, cats[i].map(aCatalogo).sort(porNombre)])) as Record<NombreCatalogo, Catalogo[]>
    if (verSueldos) {
      const ss = await cargarTodasLasFilas(listar('sueldos'), LOTE)
      sueldos.value = Object.fromEntries(ss.map((s) => [s.$id, { monto: s.monto, tipo: s.tipo } as Sueldo]))
    }
    errorCarga.value = ''
  } catch {
    errorCarga.value = 'No se pudieron cargar los datos. Verifique su conexión.'
  } finally {
    cargando.value = false
  }
}

/** Integra la respuesta de la API (sin esperar al evento Realtime). `doc` ya trae el dominio completo. */
export function integrarIngreso(doc: Ingreso & { sueldo?: Sueldo | null }) {
  const { sueldo, ...ing } = doc
  const i = ingresos.value.findIndex((x) => x.id === ing.id)
  if (i < 0) ingresos.value = [...ingresos.value, ing]
  else if (ing.version >= ingresos.value[i].version) { const c = ingresos.value.slice(); c[i] = ing; ingresos.value = c }
  if (sueldo !== undefined) {
    const s = { ...sueldos.value }
    if (sueldo) s[ing.id] = sueldo; else delete s[ing.id]
    sueldos.value = s
  }
}

/** Suscribe a cambios en vivo. Además refresca al volver a la pestaña y cada 2 min como respaldo. */
export function suscribir(): () => void {
  if (import.meta.env.VITE_DEMO === '1') return () => {}
  const canal = (t: string) => `tablesdb.${DB_ID}.tables.${tabla(t)}.rows`
  const tipoDe = (events: string[]) => events.find((e) => /\.(create|update|delete)$/.test(e))?.split('.').pop() as 'create' | 'update' | 'delete' | undefined
  const verSueldos = !!sesion.value && puedeVerSueldos(sesion.value.rol)
  const offs = [
    client.subscribe<Record<string, any>>(canal('ingresos'), (ev) => { const t = tipoDe(ev.events); if (t) ingresos.value = aplicarEvento(ingresos.value, t, ev.payload) }),
    ...(verSueldos ? [client.subscribe<Record<string, any>>(canal('sueldos'), (ev) => {
      const t = tipoDe(ev.events); if (!t) return
      const s = { ...sueldos.value }
      if (t === 'delete') delete s[ev.payload.$id]; else s[ev.payload.$id] = { monto: ev.payload.monto, tipo: ev.payload.tipo }
      sueldos.value = s
    })] : []),
  ]
  const refrescar = () => { if (document.visibilityState === 'visible') void cargarTodo() }
  document.addEventListener('visibilitychange', refrescar)
  const t = setInterval(refrescar, 120_000)
  return () => { offs.forEach((o) => o()); document.removeEventListener('visibilitychange', refrescar); clearInterval(t) }
}

export const nombreDe = (c: NombreCatalogo, id: string): string => catalogos.value[c].find((x) => x.id === id)?.nombre ?? id
