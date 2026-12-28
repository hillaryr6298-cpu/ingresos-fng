// Junta lo exportado de Appwrite con una base que ya está en uso (arrancó desde cero).
// Regla: lo que ya está en la base nueva no se toca; lo viejo se agrega y se liga a lo nuevo.
//  - Catálogos: mismo id o mismo nombre = el mismo registro.
//  - Usuarios: mismo correo = la misma persona; se queda su cuenta nueva (y su contraseña nueva).
//  - Ingresos: la misma persona con la misma fecha en las dos bases no se duplica; se reporta en `repetidos`.
// Se puede repetir sin duplicar.
import { aMysql } from './bd.js'
import { columnasParaGuardar } from './tdb.js'

const CATALOGOS = ['bases', 'areas', 'empresas', 'puestos', 'reclutadores']
const LIGAS_INGRESO = ['base_id', 'area_id', 'empresa_id', 'puesto_id', 'reclutador_id', 'creado_por']

async function insertar(pool, tabla, columnas) {
  const nombres = Object.keys(columnas)
  await pool.query(`INSERT INTO \`${tabla}\` (${nombres.map((n) => `\`${n}\``).join(', ')}) VALUES (${nombres.map(() => '?').join(', ')})`, Object.values(columnas))
}
const uno = async (pool, sql, params) => (await pool.query(sql, params))[0][0] ?? null
const existe = async (pool, tabla, id) => !!(await uno(pool, `SELECT id FROM \`${tabla}\` WHERE id = ?`, [id]))
const contar = async (pool, tabla) => Number((await uno(pool, `SELECT COUNT(*) AS n FROM \`${tabla}\``)).n)
const fecha = (v) => aMysql(v) ?? aMysql(new Date())

/**
 * @param datos lo que produce migracion/exportar-appwrite.mjs
 * @returns { tablas: { t: { leidas, agregadas, enBase } }, usuarios: { leidos, agregados, yaExistian, enBase, sinContrasena }, repetidos: [{ id, nombre, fecha }] }
 */
export async function juntar(pool, datos, { soloContar = false } = {}) {
  const filas = (t) => datos.tablas?.[t] ?? []
  // Revisar todo antes de escribir: una columna desconocida detiene todo sin dejar la mitad.
  const prep = {}
  for (const t of [...CATALOGOS, 'perfiles', 'ingresos', 'sueldos', 'auditoria'])
    prep[t] = filas(t).map((f) => ({ id: f.$id, ...columnasParaGuardar(t, f), creado: fecha(f.$createdAt), actualizado: fecha(f.$updatedAt) }))

  const mapa = new Map() // id viejo -> id con el que queda en la base
  const liga = (id) => mapa.get(id) ?? id
  const resumen = { tablas: {}, usuarios: {}, repetidos: [] }
  const agregar = async (t, fila) => { if (!soloContar) await insertar(pool, t, fila) }

  for (const t of CATALOGOS) {
    let agregadas = 0
    for (const f of prep[t]) {
      if (await existe(pool, t, f.id)) continue
      const igual = await uno(pool, `SELECT id FROM \`${t}\` WHERE nombre = ?`, [f.nombre])
      if (igual) { mapa.set(f.id, igual.id); continue }
      await agregar(t, f); agregadas++
    }
    resumen.tablas[t] = { leidas: prep[t].length, agregadas }
  }

  const sinContrasena = []
  let agregados = 0, yaExistian = 0
  for (const u of datos.usuarios ?? []) {
    const email = String(u.email).trim().toLowerCase()
    const mismo = await uno(pool, 'SELECT id FROM usuarios WHERE email = ?', [email])
    if (mismo) { mapa.set(u.$id, mismo.id); if (mismo.id !== u.$id) yaExistian++; continue }
    if (await existe(pool, 'usuarios', u.$id)) continue
    const algoritmo = u.password && u.hash ? (u.hash === 'argon2' ? 'argon2' : u.hash) : 'ninguno'
    if (algoritmo !== 'argon2') sinContrasena.push(email)
    await agregar('usuarios', {
      id: u.$id, email, nombre: u.name ?? '', hash: u.password ?? '', algoritmo,
      hash_opciones: u.hashOptions ? JSON.stringify(u.hashOptions) : null, estado: u.status ? 1 : 0, etiquetas: JSON.stringify(u.labels ?? []),
      creado: fecha(u.$createdAt), actualizado: fecha(u.$updatedAt),
    })
    agregados++
  }

  {
    let agregadas = 0
    for (const f of prep.perfiles) {
      // Si la persona ya tiene cuenta nueva, se queda su perfil nuevo.
      if (liga(f.id) !== f.id || await existe(pool, 'perfiles', f.id)) continue
      await agregar('perfiles', f); agregadas++
    }
    resumen.tablas.perfiles = { leidas: prep.perfiles.length, agregadas }
  }

  const ingresosAgregados = new Set()
  const repetidosIds = new Set()
  {
    let agregadas = 0
    for (const f of prep.ingresos) {
      if (await existe(pool, 'ingresos', f.id)) continue
      const fila = { ...f }
      for (const c of LIGAS_INGRESO) fila[c] = liga(fila[c])
      if (await uno(pool, 'SELECT id FROM ingresos WHERE nombre_norm = ? AND fecha_ingreso = ?', [fila.nombre_norm, fila.fecha_ingreso])) {
        repetidosIds.add(f.id)
        resumen.repetidos.push({ id: f.id, nombre: f.nombre, fecha: String(f.fecha_ingreso).slice(0, 10) })
        continue
      }
      await agregar('ingresos', fila); agregadas++; ingresosAgregados.add(f.id)
    }
    resumen.tablas.ingresos = { leidas: prep.ingresos.length, agregadas }
  }

  {
    // El sueldo tiene el mismo id que su ingreso: entra si su ingreso viejo está (o entra ahora) en la base.
    let agregadas = 0
    for (const f of prep.sueldos) {
      if (repetidosIds.has(f.id) || await existe(pool, 'sueldos', f.id)) continue
      if (!ingresosAgregados.has(f.id) && !(await existe(pool, 'ingresos', f.id))) continue
      await agregar('sueldos', f); agregadas++
    }
    resumen.tablas.sueldos = { leidas: prep.sueldos.length, agregadas }
  }

  {
    let agregadas = 0
    for (const f of prep.auditoria) {
      if (await existe(pool, 'auditoria', f.id)) continue
      await agregar('auditoria', { ...f, usuario_id: liga(f.usuario_id), registro_id: liga(f.registro_id) }); agregadas++
    }
    resumen.tablas.auditoria = { leidas: prep.auditoria.length, agregadas }
  }

  for (const [t, v] of Object.entries(resumen.tablas)) v.enBase = await contar(pool, t)
  resumen.usuarios = { leidos: (datos.usuarios ?? []).length, agregados, yaExistian, enBase: await contar(pool, 'usuarios'), sinContrasena }
  return resumen
}
