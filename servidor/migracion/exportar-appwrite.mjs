// Paso 1 de la migración (se corre en la PC, no en el servidor): baja TODO lo de Ingresos FNG que vive en Appwrite
// (tablas ing_* y los usuarios que tienen perfil) a un archivo JSON. Solo lee; no cambia nada en Appwrite.
//
// Uso: node migracion/exportar-appwrite.mjs --llave C:\Users\...\appwrite-fng.key --salida C:\...\appwrite-fng.json
// La llave se lee del archivo y nunca se imprime.
import { readFileSync, writeFileSync } from 'node:fs'
import { Client, Query, TablesDB, Users } from 'node-appwrite'

const arg = (n, def) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : def }
const llave = readFileSync(arg('llave', process.env.APPWRITE_KEY_FILE ?? ''), 'utf8').trim()
const salida = arg('salida')
if (!llave || !salida) { console.error('Uso: --llave <archivo> --salida <archivo.json>'); process.exit(1) }

const ENDPOINT = arg('endpoint', 'https://sfo.cloud.appwrite.io/v1')
const PROYECTO = arg('proyecto', '6ae50287002f8a4e87ba')
const DB = 'fng'
const PREFIJO = 'ing_'
const TABLAS = ['bases', 'areas', 'empresas', 'puestos', 'reclutadores', 'ingresos', 'sueldos', 'perfiles', 'auditoria']

const c = new Client().setEndpoint(ENDPOINT).setProject(PROYECTO).setKey(llave)
const tdb = new TablesDB(c)
const users = new Users(c)

async function todas(listar) {
  const filas = []
  let cursor
  for (;;) {
    const r = await listar([Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])])
    const lote = r.rows ?? r.users
    filas.push(...lote)
    if (lote.length < 100) return { filas, total: r.total }
    cursor = lote[lote.length - 1].$id
  }
}

const datos = { exportado: new Date().toISOString(), proyecto: PROYECTO, tablas: {}, usuarios: [] }
for (const t of TABLAS) {
  const { filas, total } = await todas((queries) => tdb.listRows({ databaseId: DB, tableId: PREFIJO + t, queries }))
  // Appwrite deja de contar en 5000: solo se compara cuando el total es exacto.
  if (total < 5000 && filas.length !== total) throw new Error(`${t}: se leyeron ${filas.length} de ${total}`)
  datos.tablas[t] = filas
  console.log(`${t.padEnd(13)} ${filas.length}`)
}

const conPerfil = new Set(datos.tablas.perfiles.map((p) => p.$id))
const { filas: todos } = await todas((queries) => users.list({ queries }))
datos.usuarios = todos.filter((u) => conPerfil.has(u.$id)).map((u) => ({
  $id: u.$id, email: u.email, name: u.name, status: u.status, labels: u.labels, password: u.password ?? null, hash: u.hash ?? null, hashOptions: u.hashOptions ?? null,
  $createdAt: u.$createdAt, $updatedAt: u.$updatedAt,
}))
const conHash = datos.usuarios.filter((u) => u.password).length
console.log(`usuarios      ${datos.usuarios.length} con perfil (de ${todos.length} en el proyecto); con contraseña recuperable: ${conHash}; algoritmos: ${[...new Set(datos.usuarios.map((u) => u.hash))].join(', ') || 'ninguno'}`)
const sinPerfil = datos.tablas.perfiles.filter((p) => !todos.some((u) => u.$id === p.$id)).length
if (sinPerfil) console.log(`AVISO: ${sinPerfil} perfiles no tienen usuario en Appwrite`)

writeFileSync(salida, JSON.stringify(datos))
console.log(`Guardado en ${salida}`)
