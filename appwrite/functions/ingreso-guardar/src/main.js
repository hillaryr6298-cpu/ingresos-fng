import { normalizarNombre, puedeEditar, puedeVerSueldos, validarIngreso } from '../../../../shared/dominio.ts'
import { aFila, filaADominio, salida } from '../../_comun/ingresos.js'
import { DB, ID, Query, autenticar, auditar, envolver, err, respuesta } from '../../_comun/comun.js'

const ACCIONES = ['crear', 'actualizar', 'anular', 'restaurar']
const CATALOGOS = { base_id: ['bases', 'La base'], area_id: ['areas', 'El área'], empresa_id: ['empresas', 'La empresa'], puesto_id: ['puestos', 'El puesto'], reclutador_id: ['reclutadores', 'El reclutador'] }

const conflicto = (fila) =>
  respuesta(409, { ok: false, status: 409, mensaje: 'El registro cambió.', errores: [{ campo: '', mensaje: 'El registro cambió.' }], actual: salida(fila) })
const duplicado = (anulado) =>
  err(400, 'Datos no válidos.', [{ campo: 'nombre', mensaje: anulado ? 'Esa persona ya tiene un ingreso ese día, anulado: restáurelo en lugar de capturarlo de nuevo.' : 'Esa persona ya tiene un ingreso registrado ese día.' }])

/** Cada referencia debe existir y estar activa; solo se comprueba lo que cambia (un catálogo desactivado no bloquea ediciones viejas). */
async function validarReferencias(tdb, datos, previa) {
  const errores = []
  for (const [campo, [tabla, etiqueta]] of Object.entries(CATALOGOS)) {
    if (previa && previa[campo] === datos[campo]) continue
    if (!datos[campo]) continue // ya lo marca validarIngreso
    let fila = null
    try { fila = await tdb.getRow({ databaseId: DB, tableId: tabla, rowId: datos[campo] }) } catch { /* inexistente */ }
    if (!fila || !fila.activo) errores.push({ campo, mensaje: `${etiqueta} no existe o está desactivado.` })
  }
  return errores
}

async function buscarDuplicado(tdb, datos, idPropio) {
  const { rows } = await tdb.listRows({ databaseId: DB, tableId: 'ingresos', queries: [Query.equal('nombre_norm', [normalizarNombre(datos.nombre)]), Query.limit(100)] })
  return rows.find((r) => r.$id !== idPropio && String(r.fecha_ingreso).slice(0, 10) === datos.fecha_ingreso) ?? null
}

async function escribirSueldo(tdb, id, sueldo) {
  if (sueldo === undefined) return // no se tocó
  if (sueldo === null) { await tdb.deleteRow({ databaseId: DB, tableId: 'sueldos', rowId: id }).catch(() => {}); return }
  const data = { monto: sueldo.monto, tipo: sueldo.tipo }
  try {
    await tdb.updateRow({ databaseId: DB, tableId: 'sueldos', rowId: id, data })
  } catch (e) {
    if (e.code !== 404) throw e
    await tdb.createRow({ databaseId: DB, tableId: 'sueldos', rowId: id, data })
  }
}

async function sueldoDe(tdb, id) {
  try { const s = await tdb.getRow({ databaseId: DB, tableId: 'sueldos', rowId: id }); return { monto: s.monto, tipo: s.tipo } } catch { return null }
}

export async function manejar({ tdb, ahora, uid, cuerpo }) {
  const { yo, fallo } = await autenticar(tdb, uid)
  if (fallo) return fallo
  const { accion, id, version, datos, motivo } = cuerpo ?? {}
  if (!ACCIONES.includes(accion)) return err(400, 'Acción no válida.')
  if (!puedeEditar(yo.rol)) return err(403, 'Sin permiso para modificar ingresos.')
  const verSueldos = puedeVerSueldos(yo.rol)

  if (accion === 'crear') {
    if (!datos || typeof datos !== 'object') return err(400, 'Faltan los datos.')
    const errores = [...validarIngreso(datos, ahora), ...(await validarReferencias(tdb, datos, null))]
    if (errores.length) return err(400, 'Datos no válidos.', errores)
    const igual = await buscarDuplicado(tdb, datos, null)
    if (igual) return duplicado(igual.anulado)
    let fila
    try {
      fila = await tdb.createRow({ databaseId: DB, tableId: 'ingresos', rowId: ID.unique(), data: aFila(datos, { version: 1, creadoPor: yo.uid }) })
    } catch (e) {
      if (e.code === 409) return duplicado(false) // la restricción única cubre altas simultáneas
      throw e
    }
    const sueldo = verSueldos ? datos.sueldo ?? undefined : undefined
    if (sueldo) await escribirSueldo(tdb, fila.$id, sueldo)
    await auditar(tdb, yo, { entidad: 'ingresos', registro_id: fila.$id, accion: 'crear', antes: null, despues: { ...filaADominio(fila), sueldo: sueldo ?? null } }, ahora)
    return respuesta(200, { ok: true, doc: salida(fila, sueldo ?? null) })
  }

  if (!id) return err(400, 'Falta el id.')
  let previa
  try { previa = await tdb.getRow({ databaseId: DB, tableId: 'ingresos', rowId: id }) } catch { return err(404, 'Ingreso no encontrado.') }
  if (previa.version !== version) return conflicto(previa)

  let nuevo = previa
  let datosNuevos = null
  if (accion === 'actualizar') {
    if (previa.anulado) return err(400, 'El ingreso está anulado: restáurelo antes de editarlo.')
    if (!datos || typeof datos !== 'object') return err(400, 'Faltan los datos.')
    const errores = [...validarIngreso(datos, ahora), ...(await validarReferencias(tdb, datos, previa))]
    if (errores.length) return err(400, 'Datos no válidos.', errores)
    const cambiaClave = normalizarNombre(datos.nombre) !== previa.nombre_norm || datos.fecha_ingreso !== String(previa.fecha_ingreso).slice(0, 10)
    if (cambiaClave && (await buscarDuplicado(tdb, datos, id))) return duplicado(false)
    datosNuevos = aFila(datos, { version: previa.version + 1, creadoPor: yo.uid, previa })
  } else if (accion === 'anular') {
    if (previa.anulado) return err(400, 'El ingreso ya está anulado.')
    if (!motivo || !String(motivo).trim()) return err(400, 'Anular exige un motivo.', [{ campo: 'motivo', mensaje: 'Escriba el motivo de la anulación.' }])
    datosNuevos = { anulado: true, motivo_anulacion: String(motivo).trim().slice(0, 300) }
  } else {
    if (!previa.anulado) return err(400, 'El ingreso no está anulado.')
    datosNuevos = { anulado: false, motivo_anulacion: '' }
  }

  // Compare-and-swap atómico: el incremento acotado solo prospera si nadie avanzó la versión desde que se leyó.
  try {
    await tdb.incrementRowColumn({ databaseId: DB, tableId: 'ingresos', rowId: id, column: 'version', value: 1, max: previa.version + 1 })
  } catch (e) {
    if (e.code === 400 || e.code === 409) return conflicto(await tdb.getRow({ databaseId: DB, tableId: 'ingresos', rowId: id }))
    throw e
  }
  delete datosNuevos.version // ya incrementada
  try {
    nuevo = await tdb.updateRow({ databaseId: DB, tableId: 'ingresos', rowId: id, data: datosNuevos })
  } catch (e) {
    if (e.code === 409) return duplicado(false)
    throw e
  }
  const sueldoAntes = verSueldos ? await sueldoDe(tdb, id) : null
  if (accion === 'actualizar' && verSueldos) await escribirSueldo(tdb, id, datos.sueldo)
  const sueldoDespues = accion === 'actualizar' && verSueldos && datos.sueldo !== undefined ? datos.sueldo : sueldoAntes
  await auditar(tdb, yo, {
    entidad: 'ingresos', registro_id: id, accion,
    antes: { ...filaADominio(previa), anulado: !!previa.anulado, sueldo: sueldoAntes },
    despues: { ...filaADominio(nuevo), anulado: !!nuevo.anulado, sueldo: sueldoDespues },
  }, ahora)
  return respuesta(200, { ok: true, doc: salida(nuevo, sueldoDespues) })
}

export default envolver(manejar)
