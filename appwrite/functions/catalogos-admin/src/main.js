import { limpiarNombre } from '../../../../shared/dominio.ts'
import { claveCatalogo } from '../../../../shared/importacion.ts'
import { DB, Query, autenticar, auditar, envolver, err, respuesta } from '../../_comun/comun.js'

const CATALOGOS = ['bases', 'areas', 'empresas', 'puestos', 'reclutadores']
const MAX_NOMBRE = 80
const MAX_ALIAS = 30
const slug = (clave) => clave.toLowerCase().replace(/\s+/g, '-').slice(0, 36).replace(/-$/, '')

export async function manejar({ tdb, ahora, uid, cuerpo }) {
  const { yo, fallo } = await autenticar(tdb, uid)
  if (fallo) return fallo
  if (yo.rol !== 'admin') return err(403, 'Solo el administrador gestiona los catálogos.')
  const { catalogo, accion, id, nombre, alias } = cuerpo ?? {}
  if (!CATALOGOS.includes(catalogo)) return err(400, 'Catálogo no válido.')
  const aud = (rid, a, antes, despues) => auditar(tdb, yo, { entidad: catalogo, registro_id: rid, accion: a, antes, despues }, ahora)
  const todos = async () => (await tdb.listRows({ databaseId: DB, tableId: catalogo, queries: [Query.limit(500)] })).rows
  /** ¿Otro registro ya usa este nombre o alias? */
  const choca = (filas, clave, exceptoId) => filas.some((f) => f.$id !== exceptoId && (claveCatalogo(f.nombre) === clave || (f.alias ?? []).some((a) => claveCatalogo(a) === clave)))

  if (accion === 'crear') {
    const n = limpiarNombre(nombre ?? '')
    if (!n || n.length > MAX_NOMBRE) return err(400, `El nombre es obligatorio (máx. ${MAX_NOMBRE} caracteres).`)
    const clave = claveCatalogo(n)
    if (!clave) return err(400, 'Nombre no válido.')
    if (choca(await todos(), clave, null)) return err(409, 'Ya existe un registro con ese nombre o alias.')
    const rowId = slug(clave)
    try {
      await tdb.createRow({ databaseId: DB, tableId: catalogo, rowId, data: { nombre: n, alias: [], activo: true } })
    } catch (e) {
      if (e.code === 409) return err(409, 'Ya existe un registro con ese nombre.')
      throw e
    }
    await aud(rowId, 'crear', null, { nombre: n })
    return respuesta(200, { ok: true, id: rowId })
  }

  if (!['renombrar', 'activar', 'desactivar', 'agregar_alias'].includes(accion)) return err(400, 'Acción no válida.')
  let fila
  try { fila = await tdb.getRow({ databaseId: DB, tableId: catalogo, rowId: id ?? '' }) } catch { return err(404, 'Registro no encontrado.') }

  if (accion === 'activar' || accion === 'desactivar') {
    const activo = accion === 'activar'
    await tdb.updateRow({ databaseId: DB, tableId: catalogo, rowId: id, data: { activo } })
    await aud(id, accion, { nombre: fila.nombre, activo: fila.activo }, { nombre: fila.nombre, activo })
    return respuesta(200, { ok: true })
  }
  if (accion === 'renombrar') {
    const n = limpiarNombre(nombre ?? '')
    if (!n || n.length > MAX_NOMBRE) return err(400, `El nombre es obligatorio (máx. ${MAX_NOMBRE} caracteres).`)
    if (choca(await todos(), claveCatalogo(n), id)) return err(409, 'Ya existe un registro con ese nombre o alias.')
    await tdb.updateRow({ databaseId: DB, tableId: catalogo, rowId: id, data: { nombre: n } })
    await aud(id, 'renombrar', { nombre: fila.nombre }, { nombre: n })
    return respuesta(200, { ok: true })
  }
  // agregar_alias
  const a = limpiarNombre(alias ?? '')
  if (!a || a.length > MAX_NOMBRE) return err(400, 'El alias es obligatorio (máx. 80 caracteres).')
  if ((fila.alias ?? []).length >= MAX_ALIAS) return err(400, `Máximo ${MAX_ALIAS} alias por registro.`)
  if (choca(await todos(), claveCatalogo(a), id) || claveCatalogo(fila.nombre) === claveCatalogo(a)) return err(409, 'Ese nombre o alias ya pertenece a un registro.')
  const nuevos = [...(fila.alias ?? []), a]
  await tdb.updateRow({ databaseId: DB, tableId: catalogo, rowId: id, data: { alias: nuevos } })
  await aud(id, 'agregar_alias', { alias: fila.alias ?? [] }, { alias: nuevos })
  return respuesta(200, { ok: true })
}

export default envolver(manejar)
