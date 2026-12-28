// Paso 2 de la migración (se corre en el servidor): carga el JSON exportado de Appwrite en la base de servidor/.env.
// Uso: node migracion/importar.mjs --archivo /ruta/appwrite-fng.json [--solo-contar]
import { readFileSync } from 'node:fs'
import { crearEsquema, crearPool } from '../src/bd.js'
import { leerConfig } from '../src/config.js'
import { importar } from '../src/importar.js'

const i = process.argv.indexOf('--archivo')
const archivo = i > 0 ? process.argv[i + 1] : null
const soloContar = process.argv.includes('--solo-contar')
if (!archivo) { console.error('Uso: --archivo <appwrite-fng.json> [--solo-contar]'); process.exit(1) }

const cfg = leerConfig().mysql
await crearEsquema(cfg)
const pool = crearPool(cfg)
try {
  const r = await importar(pool, JSON.parse(readFileSync(archivo, 'utf8')), { soloContar })
  console.log(soloContar ? 'SOLO CONTAR (no se escribió nada)' : 'Importado')
  for (const [t, { leidas, enBase }] of Object.entries(r.tablas)) console.log(`${t.padEnd(13)} archivo ${String(leidas).padStart(6)}   base ${String(enBase).padStart(6)}`)
  console.log(`usuarios      archivo ${String(r.usuarios.leidos).padStart(6)}   base ${String(r.usuarios.enBase).padStart(6)}`)
  if (r.usuarios.sinContrasena.length) console.log(`Sin contraseña recuperable (habrá que restablecerla): ${r.usuarios.sinContrasena.length}`)
} finally { await pool.end() }
