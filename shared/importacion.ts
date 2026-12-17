import { NOMBRE_MES, inferirTipoSueldo, limpiarNombre, normalizarNombre, parseSueldo, type IngresoInput, type TipoMovimiento } from './dominio.ts'

/** Clave para comparar valores de catálogo: mayúsculas, sin acentos ni puntuación, espacios únicos. */
export function claveCatalogo(s: string): string {
  return normalizarNombre(s).replace(/[^A-Z0-9]+/g, ' ').trim()
}

export type EstadoPropuesta = 'exacto' | 'probable' | 'ambiguo' | 'nuevo'
export type Propuesta = { valor: string; ocurrencias: number; destino: string | null; estado: EstadoPropuesta }

function distancia(a: string, b: string): number {
  const m = a.length, n = b.length
  let previa = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const actual = [i]
    for (let j = 1; j <= n; j++)
      actual[j] = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    previa = actual
  }
  return previa[n]
}
const numeros = (c: string) => c.replace(/\D+/g, ' ').trim()
/** Palabras cortas distintas (A/B/C, B1/B2…) son niveles o números, no erratas. */
const nivelDistinto = (a: string, b: string) => {
  const x = a.split(' '), y = b.split(' ')
  return x.length === y.length && x.some((t, i) => t !== y[i] && t.length <= 2 && y[i].length <= 2)
}
const parecidos = (a: string, b: string) => numeros(a) === numeros(b) && !nivelDistinto(a, b) && distancia(a, b) <= (Math.min(a.length, b.length) < 8 ? 1 : 2)
const palabras = (c: string) => new Set(c.split(' '))
const subconjuntoPropio = (a: Set<string>, b: Set<string>) => a.size >= 2 && a.size < b.size && [...a].every((p) => b.has(p))

/**
 * Propone cómo unificar las variantes de un catálogo (bases, reclutadores…).
 * - 'exacto'/'nuevo': valor canónico (existe / no existe en el catálogo).
 * - 'probable': error de ortografía de otro valor; destino = el canónico (catálogo > más frecuente > alfabético).
 * - 'ambiguo': podría ser la misma persona (una forma contiene a la otra); sin destino, decide RH.
 */
export function proponerUnificacion(valores: string[], catalogo: string[]): Propuesta[] {
  const datos = new Map<string, { valor: string; n: number }>()
  for (const v of valores) {
    const c = claveCatalogo(v)
    if (!c) continue
    const d = datos.get(c)
    if (d) d.n++
    else datos.set(c, { valor: v.trim(), n: 1 })
  }
  const claves = [...datos.keys()]
  const delCatalogo = new Map(catalogo.map((v) => [claveCatalogo(v), v]))
  const todas = [...new Set([...claves, ...delCatalogo.keys()])]

  const padre = new Map(todas.map((c) => [c, c]))
  const raiz = (c: string): string => (padre.get(c) === c ? c : (padre.set(c, raiz(padre.get(c)!)), padre.get(c)!))
  const unir = (a: string, b: string) => padre.set(raiz(a), raiz(b))
  for (let i = 0; i < todas.length; i++)
    for (let j = i + 1; j < todas.length; j++) if (parecidos(todas[i], todas[j])) unir(todas[i], todas[j])

  const grupos = new Map<string, string[]>()
  for (const c of todas) grupos.set(raiz(c), [...(grupos.get(raiz(c)) ?? []), c])
  const canonico = new Map<string, string>()
  for (const miembros of grupos.values()) {
    const mejor = [...miembros].sort((a, b) =>
      Number(delCatalogo.has(b)) - Number(delCatalogo.has(a)) || (datos.get(b)?.n ?? 0) - (datos.get(a)?.n ?? 0) || a.localeCompare(b))[0]
    for (const m of miembros) canonico.set(m, mejor)
  }

  // Ambigüedad: grupos cuyo canónico contiene (o está contenido en) las palabras de otro grupo.
  const ambiguos = new Set<string>()
  const reps = [...new Set(canonico.values())]
  for (let i = 0; i < reps.length; i++)
    for (let j = 0; j < reps.length; j++)
      if (i !== j && subconjuntoPropio(palabras(reps[i]), palabras(reps[j]))) { ambiguos.add(reps[i]); ambiguos.add(reps[j]) }

  const etiqueta = (c: string) => delCatalogo.get(c) ?? datos.get(c)?.valor ?? c
  return claves.map((c) => {
    const d = datos.get(c)!
    const can = canonico.get(c)!
    if (ambiguos.has(can)) return { valor: d.valor, ocurrencias: d.n, destino: null, estado: 'ambiguo' as const }
    if (can !== c) return { valor: d.valor, ocurrencias: d.n, destino: etiqueta(can), estado: 'probable' as const }
    return { valor: d.valor, ocurrencias: d.n, destino: delCatalogo.has(c) ? etiqueta(c) : null, estado: delCatalogo.has(c) ? ('exacto' as const) : ('nuevo' as const) }
  })
}

/** SUS|REP|NC del Excel (texto libre) → tipo de movimiento + nota con el resto del texto. */
export function mapearMovimiento(texto: string | null): { tipo: TipoMovimiento | null; nota: string } {
  const t = (texto ?? '').trim()
  if (!t) return { tipo: null, nota: '' }
  const limpio = normalizarNombre(t).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  const toks = limpio.split(' ')
  const quita = (...claves: string[]) => toks.filter((x) => !claves.includes(x)).join(' ').replace(/\bPOR CRECIMIENTO\b/, '').trim()
  if (/\bPROMOCION\b/.test(limpio)) return { tipo: 'PROMOCION', nota: quita('PROMOCION') }
  if (/\b(REPOSICION|REP)\b/.test(limpio)) return { tipo: 'REPOSICION', nota: quita('REPOSICION', 'REP') }
  if (/\b(SUSTITUCION|SUS)\b/.test(limpio)) return { tipo: 'SUSTITUCION', nota: quita('SUSTITUCION', 'SUS') }
  if (/\b(NC|INC)\b/.test(limpio) || /\bPOR CRECIMIENTO\b/.test(limpio) || /\bNUEVA CREACION\b/.test(limpio))
    return { tipo: 'NUEVA_CREACION', nota: quita('NC', 'INC', 'NUEVA', 'CREACION') }
  return { tipo: null, nota: limpio.slice(0, 300) }
}

export type RegistroExcel = {
  fila: number; nombre: string; base: string; area: string; empresa: string; puesto: string
  fecha: string; sueldo: number | null; reclutador: string; movimiento: string | null
}
type Aviso = { fila: number; mensaje: string }

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
/** Date, serie de Excel o texto (aaaa-mm-dd, dd/mm/aaaa) → 'AAAA-MM-DD' o null. */
function fechaISO(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : iso(Math.round(v.getTime() / 86_400_000) * 86_400_000)
  if (typeof v === 'number' && v > 20_000 && v < 80_000) return iso(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000)
  if (typeof v !== 'string') return null
  const t = v.trim()
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  if (!m) { const d = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t); if (d) m = [d[0], d[3], d[2].padStart(2, '0'), d[1].padStart(2, '0')] as unknown as RegExpExecArray }
  if (!m) return null
  const f = `${m[1]}-${m[2]}-${m[3]}`
  return iso(Date.parse(f + 'T00:00:00Z')) === f ? f : null
}

const COLUMNAS: Record<string, keyof RegistroExcel | 'mes'> = {
  NOMBRE: 'nombre', BASE: 'base', AREA: 'area', EMPRESA: 'empresa', PUESTO: 'puesto', 'FECHA DE INGRESO': 'fecha',
  SUELDO: 'sueldo', RECLUTADOR: 'reclutador', 'SUS REP NC': 'movimiento', MES: 'mes',
}

export function parsearHoja(filas: unknown[][]): { registros: RegistroExcel[]; advertencias: Aviso[]; errores: Aviso[] } {
  const registros: RegistroExcel[] = [], advertencias: Aviso[] = [], errores: Aviso[] = []
  const hi = filas.findIndex((f) => (f ?? []).some((c) => claveCatalogo(String(c ?? '')) === 'NOMBRE'))
  if (hi < 0) return { registros, advertencias, errores: [{ fila: 1, mensaje: 'No se encontró la columna NOMBRE. ¿Es la hoja correcta?' }] }
  const col: Record<string, number> = {}
  filas[hi].forEach((c, i) => { const k = COLUMNAS[claveCatalogo(String(c ?? ''))]; if (k && !(k in col)) col[k] = i })
  if (!('fecha' in col)) return { registros, advertencias, errores: [{ fila: hi + 1, mensaje: 'No se encontró la columna FECHA DE INGRESO.' }] }
  const celda = (f: unknown[], k: string) => (k in col ? f[col[k]] : undefined)
  const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

  for (let i = hi + 1; i < filas.length; i++) {
    const f = filas[i] ?? [], n = i + 1
    const nombre = texto(celda(f, 'nombre'))
    if (!nombre) continue
    const fecha = fechaISO(celda(f, 'fecha'))
    if (!fecha) { errores.push({ fila: n, mensaje: `Fecha de ingreso no válida: "${texto(celda(f, 'fecha'))}".` }); continue }
    const mes = texto(celda(f, 'mes')).toUpperCase()
    const mesFecha = NOMBRE_MES[Number(fecha.slice(5, 7)) - 1]
    if (mes && normalizarNombre(mes) !== mesFecha) advertencias.push({ fila: n, mensaje: `El mes del Excel (${mes}) no coincide con la fecha (${mesFecha}); se usa la fecha.` })
    const sueldo = parseSueldo(celda(f, 'sueldo'))
    if (sueldo === null) advertencias.push({ fila: n, mensaje: 'Sueldo vacío o ilegible; se importa sin sueldo.' })
    registros.push({
      fila: n, nombre, base: texto(celda(f, 'base')), area: texto(celda(f, 'area')), empresa: texto(celda(f, 'empresa')),
      puesto: texto(celda(f, 'puesto')), fecha, sueldo, reclutador: texto(celda(f, 'reclutador')), movimiento: texto(celda(f, 'movimiento')) || null,
    })
  }
  return { registros, advertencias, errores }
}

/**
 * A qué valor del catálogo va una variante, según la propuesta y lo que decidió RH.
 * `decision`: nombre elegido, o 'OTRA' (es otra persona/cosa: se queda como está). Un 'ambiguo' sin decisión lanza error.
 */
export function destinoDe(p: Propuesta, decision: string | undefined): string {
  if (decision === 'OTRA') return p.valor
  if (decision) return decision
  if (p.estado === 'ambiguo') throw new Error(`Falta decidir a quién corresponde «${p.valor}».`)
  return p.destino ?? p.valor
}

export type IdsCatalogo = Record<'bases' | 'areas' | 'empresas' | 'puestos' | 'reclutadores', Record<string, string>>

/** Registros del Excel → filas listas para la API. `ids` va por claveCatalogo(valor) → id del catálogo. */
export function construirFilas(registros: RegistroExcel[], ids: IdsCatalogo): IngresoInput[] {
  return registros.map((r) => {
    const id = (cat: keyof IdsCatalogo, valor: string) => {
      const v = ids[cat][claveCatalogo(valor)]
      if (!v) throw new Error(`Fila ${r.fila}: no se resolvió ${cat.replace(/s$/, '')} «${valor}».`)
      return v
    }
    const { tipo, nota } = mapearMovimiento(r.movimiento)
    return {
      nombre: limpiarNombre(r.nombre), base_id: id('bases', r.base), area_id: id('areas', r.area), empresa_id: id('empresas', r.empresa),
      puesto_id: id('puestos', r.puesto), reclutador_id: id('reclutadores', r.reclutador), fecha_ingreso: r.fecha,
      tipo_movimiento: tipo, nota, sueldo: r.sueldo === null ? null : { monto: r.sueldo, tipo: inferirTipoSueldo(r.sueldo) },
    }
  })
}
