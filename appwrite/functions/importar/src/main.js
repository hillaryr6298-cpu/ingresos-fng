import { normalizarNombre, validarIngreso } from '../../../../shared/dominio.ts'
import { aFila } from '../../_comun/ingresos.js'
import { DB, ID, Query, autenticar, auditar, envolver, err, respuesta } from '../../_comun/comun.js'

const MAX_VALIDAR = 600   // solo lecturas
const MAX_CONFIRMAR = 60  // ≈ 3 llamadas por fila: cabe en el límite de 30 s de una ejecución síncrona
const PARALELO = 10
const CATALOGOS = { base_id: 'bases', area_id: 'areas', empresa_id: 'empresas', puesto_id: 'puestos', reclutador_id: 'reclutadores' }
const clave = (nombre, fecha) => `${normalizarNombre(nombre ?? '')}|${fecha}`

export async function manejar({ tdb, ahora, uid, cuerpo }) {
  const { yo, fallo } = await autenticar(tdb, uid)
  if (fallo) return fallo
  if (yo.rol !== 'admin') return err(403, 'Solo el administrador puede importar.')
  const { filas, confirmar, omitirExistentes } = cuerpo ?? {}
  if (!Array.isArray(filas) || filas.length === 0) return err(400, 'No hay filas para importar.')
  if (filas.length > (confirmar ? MAX_CONFIRMAR : MAX_VALIDAR))
    return err(400, confirmar ? `Importe como máximo ${MAX_CONFIRMAR} filas por vez.` : `Valide como máximo ${MAX_VALIDAR} filas por vez.`)

  const activos = {}
  for (const [campo, tabla] of Object.entries(CATALOGOS)) {
    const { rows } = await tdb.listRows({ databaseId: DB, tableId: tabla, queries: [Query.limit(500)] })
    activos[campo] = new Map(rows.map((r) => [r.$id, !!r.activo]))
  }
  const nombres = [...new Set(filas.map((f) => normalizarNombre(f?.nombre ?? '')).filter(Boolean))]
  const existentes = new Set()
  for (let i = 0; i < nombres.length; i += 50) {
    const { rows } = await tdb.listRows({ databaseId: DB, tableId: 'ingresos', queries: [Query.equal('nombre_norm', nombres.slice(i, i + 50)), Query.limit(1000)] })
    for (const r of rows) existentes.add(`${r.nombre_norm}|${String(r.fecha_ingreso).slice(0, 10)}`)
  }

  const errores = []
  const omitir = new Set()
  const vistos = new Set()
  let existentesN = 0
  filas.forEach((f, idx) => {
    const n = idx + 1
    const e = (m) => errores.push({ fila: n, mensaje: m })
    if (!f || typeof f !== 'object') return e('Fila no válida.')
    for (const p of validarIngreso(f, ahora)) e(p.mensaje)
    for (const [campo, mapa] of Object.entries(activos)) if (f[campo] && !mapa.get(f[campo])) e(`${campo}: el catálogo no existe o está desactivado.`)
    const k = clave(f.nombre, f.fecha_ingreso)
    if (vistos.has(k)) e('Persona repetida con la misma fecha dentro del lote.')
    vistos.add(k)
    if (existentes.has(k)) {
      existentesN++
      if (omitirExistentes) omitir.add(idx)
      else e('Ya existe un ingreso de esa persona ese día.')
    }
  })

  if (!confirmar) {
    const conError = new Set(errores.map((x) => x.fila)).size
    return respuesta(200, { ok: true, validas: filas.length - conError - omitir.size, errores, existentes: existentesN })
  }
  if (errores.length) return respuesta(400, { ok: false, status: 400, mensaje: 'Hay filas con errores; no se importó nada.', errores })

  // Escritura en bloques paralelos; si algo falla se revierte todo lo escrito en esta llamada.
  const porEscribir = filas.filter((_, i) => !omitir.has(i))
  const ingresosCreados = [], sueldosCreados = []
  try {
    for (let i = 0; i < porEscribir.length; i += PARALELO) {
      const resultados = await Promise.allSettled(porEscribir.slice(i, i + PARALELO).map(async (f) => {
        const fila = await tdb.createRow({ databaseId: DB, tableId: 'ingresos', rowId: ID.unique(), data: aFila(f, { version: 1, creadoPor: yo.uid }) })
        ingresosCreados.push(fila)
        if (f.sueldo) {
          await tdb.createRow({ databaseId: DB, tableId: 'sueldos', rowId: fila.$id, data: { monto: f.sueldo.monto, tipo: f.sueldo.tipo } })
          sueldosCreados.push(fila.$id)
        }
      }))
      const mal = resultados.find((r) => r.status === 'rejected')
      if (mal) throw mal.reason
    }
    await Promise.all(ingresosCreados.map((fila) =>
      auditar(tdb, yo, { entidad: 'ingresos', registro_id: fila.$id, accion: 'importar', antes: null, despues: { nombre: fila.nombre, fecha_ingreso: String(fila.fecha_ingreso).slice(0, 10) } }, ahora)))
  } catch (e) {
    await Promise.allSettled([
      ...sueldosCreados.map((id) => tdb.deleteRow({ databaseId: DB, tableId: 'sueldos', rowId: id })),
      ...ingresosCreados.map((fila) => tdb.deleteRow({ databaseId: DB, tableId: 'ingresos', rowId: fila.$id })),
    ])
    if (e?.code === 409) return err(400, 'Alguno de los ingresos ya existía; vuelva a validar el archivo.')
    throw e
  }
  return respuesta(200, { ok: true, creadas: ingresosCreados.length, omitidas: omitir.size })
}

export default envolver(manejar)
