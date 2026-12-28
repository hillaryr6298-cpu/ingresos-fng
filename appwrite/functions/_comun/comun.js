import { ID, Query } from './consultas.js'

// Nombre lógico de la base (el adaptador de MySQL lo ignora: la base ya es propia).
export const DB = 'fng'
export { ID, Query }

export const respuesta = (status, body) => ({ status, body })
export const err = (status, mensaje, errores) =>
  respuesta(status, { ok: false, status, mensaje, errores: errores ?? [{ campo: '', mensaje }] })

/** El perfil en la base de datos (no las etiquetas del JWT) es la fuente de verdad del rol. */
export async function autenticar(tdb, uid) {
  if (!uid) return { fallo: err(401, 'Sesión requerida.') }
  let p
  try {
    p = await tdb.getRow({ databaseId: DB, tableId: 'perfiles', rowId: uid })
  } catch {
    return { fallo: err(403, 'Perfil no encontrado.') }
  }
  if (!p.activo) return { fallo: err(403, 'Usuario desactivado.') }
  return { yo: { uid, nombre: p.nombre, rol: p.rol, debeCambiar: !!p.debe_cambiar } }
}

export async function auditar(tdb, yo, { entidad, registro_id, accion, antes, despues }, ahora) {
  await tdb.createRow({
    databaseId: DB, tableId: 'auditoria', rowId: ID.unique(),
    data: {
      ts: ahora.toISOString(), usuario_id: yo.uid, usuario_nombre: yo.nombre, entidad, registro_id, accion,
      antes: antes == null ? null : JSON.stringify(antes).slice(0, 15000),
      despues: despues == null ? null : JSON.stringify(despues).slice(0, 15000),
    },
  })
}

/** Traduce el rechazo de la política de contraseñas a un mensaje accionable. */
export function mensajePolitica(msg = '') {
  const m = msg.toLowerCase()
  if (m.includes('exposed') || m.includes('breach')) return 'Esa contraseña aparece en filtraciones públicas; elija otra.'
  if (m.includes('personal')) return 'La contraseña no debe contener su nombre, correo ni identificador.'
  if (m.includes('common') || m.includes('dictionary')) return 'Es una contraseña demasiado común; elija otra.'
  if (m.includes('history')) return 'No puede reutilizar una contraseña anterior.'
  return 'La contraseña no cumple la política de seguridad.'
}
export const errorPolitica = (e, campo) =>
  e?.code === 400 ? err(400, mensajePolitica(e.message), [{ campo, mensaje: mensajePolitica(e.message) }]) : null
