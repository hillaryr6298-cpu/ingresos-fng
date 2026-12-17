// MODO DEMO (VITE_DEMO=1): datos anonimizados en memoria para ver y probar la interfaz sin Appwrite.
import { inferirTipoSueldo, limpiarNombre, normalizarNombre, parseSueldo, validarIngreso, type IngresoInput } from '../../shared/dominio'
import type { Ingreso } from '../../shared/graficas'
import { claveCatalogo, mapearMovimiento, proponerUnificacion } from '../../shared/importacion'
import type { Catalogo, Sueldo } from './datos'
import hoja from './__fixtures__/hoja-ingresos.json'
import type { Sesion } from './auth'
import { catalogos, ingresos, sueldos, type NombreCatalogo } from './store'
import { hoyLocal } from './formato'

const slug = (s: string) => claveCatalogo(s).toLowerCase().replace(/\s+/g, '-')

export function sesionDemo(): Sesion {
  const rol = new URLSearchParams(location.search).get('rol')
  return { id: 'demo', nombre: 'Demo RH', rol: rol === 'capturista' || rol === 'consulta' ? rol : 'admin', email: 'demo@fng.test', debeCambiar: false }
}

export function datosDemo() {
  const filas = (hoja as unknown[][]).slice(1)
  const unificar = (col: number): ((v: unknown) => string) => {
    const valores = filas.map((r) => String(r[col] ?? '').trim()).filter(Boolean)
    const m = new Map(proponerUnificacion(valores, []).map((p) => [claveCatalogo(p.valor), p.estado === 'probable' && p.destino ? p.destino : p.valor]))
    return (v) => m.get(claveCatalogo(String(v ?? ''))) ?? String(v ?? '').trim()
  }
  const [base, area, empresa, puesto] = [1, 2, 3, 4].map(unificar)
  const rec = (v: unknown) => String(v ?? '').trim() // los reclutadores del demo están anonimizados ("RECLUTADOR 01…") y se parecerían entre sí
  const cats: Record<NombreCatalogo, Map<string, Catalogo>> = { bases: new Map(), areas: new Map(), empresas: new Map(), puestos: new Map(), reclutadores: new Map() }
  const id = (c: NombreCatalogo, nombre: string) => {
    const k = slug(nombre) || 'sin-dato'
    if (!cats[c].has(k)) cats[c].set(k, { id: k, nombre: limpiarNombre(nombre) || 'SIN DATO', alias: [], activo: true })
    return k
  }
  const ings: Ingreso[] = []
  const ss: Record<string, Sueldo> = {}
  filas.forEach((r, n) => {
    const mov = mapearMovimiento(r[10] == null ? null : String(r[10]))
    const iid = `d${n}`
    ings.push({
      id: iid, version: 1, anulado: false, nombre: limpiarNombre(String(r[0])), base_id: id('bases', base(r[1])), area_id: id('areas', area(r[2])),
      empresa_id: id('empresas', empresa(r[3])), puesto_id: id('puestos', puesto(r[4])), reclutador_id: id('reclutadores', rec(r[9])),
      fecha_ingreso: String(r[5]), tipo_movimiento: mov.tipo, nota: mov.nota,
    })
    const m = parseSueldo(r[8])
    if (m) ss[iid] = { monto: m, tipo: inferirTipoSueldo(m) }
  })
  const catalogos = Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, [...v.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))])) as Record<NombreCatalogo, Catalogo[]>
  const perfiles = [{ id: 'demo', nombre: 'Persona Demo', rol: 'admin', activo: true, email: 'demo@ejemplo.invalid' }, { id: 'p2', nombre: 'Auxiliar Demo', rol: 'capturista', activo: true, email: 'aux@ejemplo.invalid' }]
  return { ingresos: ings, sueldos: ss, catalogos, perfiles }
}

let contador = 0
const bad = (status: number, mensaje: string, errores: { campo: string; mensaje: string }[] = [], actual?: unknown) => ({ ok: false as const, status, mensaje, errores, actual })

/** Simula la Function `ingresos-api` (solo el módulo de ingresos) sobre el almacén en memoria. */
export async function ejecutarDemo(modulo: string, c: Record<string, any>) {
  await new Promise((r) => setTimeout(r, 120))
  if (modulo === 'catalogos' && c.accion === 'crear') {
    const lista = catalogos.value[c.catalogo as NombreCatalogo]
    if (!lista.some((x) => claveCatalogo(x.nombre) === claveCatalogo(String(c.nombre)))) {
      const nuevo = { id: `c${++contador}`, nombre: limpiarNombre(String(c.nombre)), alias: [], activo: true }
      catalogos.value = { ...catalogos.value, [c.catalogo]: [...lista, nuevo] }
    }
    return { ok: true as const }
  }
  if (modulo === 'importar') {
    const filas = (c.filas ?? []) as IngresoInput[]
    const claves = new Set(ingresos.value.map((i) => `${normalizarNombre(i.nombre)}|${i.fecha_ingreso}`))
    const nuevas = filas.filter((f) => !claves.has(`${normalizarNombre(f.nombre)}|${f.fecha_ingreso}`))
    if (!c.confirmar) return { ok: true as const, validas: nuevas.length, errores: [], existentes: filas.length - nuevas.length }
    for (const { sueldo, ...f } of nuevas) {
      const id = `n${++contador}`
      ingresos.value = [...ingresos.value, { ...f, nota: f.nota ?? '', id, version: 1, anulado: false, motivo_anulacion: '' }]
      if (sueldo) sueldos.value = { ...sueldos.value, [id]: sueldo }
    }
    return { ok: true as const, creadas: nuevas.length, omitidas: filas.length - nuevas.length }
  }
  if (modulo !== 'ingresos') return { ok: true as const }
  const { accion, id, version, datos, motivo } = c as { accion: string; id?: string; version?: number; datos?: IngresoInput; motivo?: string }
  const previa = id ? ingresos.value.find((i) => i.id === id) : undefined
  const guardar = (ing: Ingreso, sueldo?: Sueldo | null) => {
    ingresos.value = previa ? ingresos.value.map((x) => (x.id === ing.id ? ing : x)) : [...ingresos.value, ing]
    if (sueldo !== undefined) { const s = { ...sueldos.value }; if (sueldo) s[ing.id] = sueldo; else delete s[ing.id]; sueldos.value = s }
    return { ok: true as const, doc: { ...ing, sueldo: sueldos.value[ing.id] ?? null } }
  }
  const choca = (d: IngresoInput, propio?: string) => ingresos.value.find((i) => i.id !== propio && normalizarNombre(i.nombre) === normalizarNombre(d.nombre) && i.fecha_ingreso === d.fecha_ingreso)
  if (accion === 'crear' || accion === 'actualizar') {
    if (!datos) return bad(400, 'Faltan los datos.')
    const errores = validarIngreso(datos, hoyLocal())
    if (errores.length) return bad(400, 'Datos no válidos.', errores)
    const otro = choca(datos, id)
    if (otro) return bad(400, 'Datos no válidos.', [{ campo: 'nombre', mensaje: otro.anulado ? 'Esa persona ya tiene un ingreso ese día, anulado: restáurelo en lugar de capturarlo de nuevo.' : 'Esa persona ya tiene un ingreso registrado ese día.' }])
    const { sueldo, ...resto } = datos
    if (accion === 'crear') return guardar({ ...resto, nombre: limpiarNombre(datos.nombre), id: `n${++contador}`, version: 1, anulado: false, motivo_anulacion: '', nota: datos.nota ?? '' }, sueldo ?? null)
    if (!previa) return bad(404, 'Ingreso no encontrado.')
    if (previa.version !== version) return bad(409, 'El registro cambió.', [], previa)
    return guardar({ ...previa, ...resto, nombre: limpiarNombre(datos.nombre), nota: datos.nota ?? '', version: previa.version + 1 }, sueldo)
  }
  if (!previa) return bad(404, 'Ingreso no encontrado.')
  if (previa.version !== version) return bad(409, 'El registro cambió.', [], previa)
  if (accion === 'anular') {
    if (!motivo?.trim()) return bad(400, 'Anular exige un motivo.', [{ campo: 'motivo', mensaje: 'Escriba el motivo de la anulación.' }])
    return guardar({ ...previa, anulado: true, motivo_anulacion: motivo.trim(), version: previa.version + 1 })
  }
  if (accion === 'restaurar') return guardar({ ...previa, anulado: false, motivo_anulacion: '', version: previa.version + 1 })
  return bad(400, 'Acción no válida.')
}
