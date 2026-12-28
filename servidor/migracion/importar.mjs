// Paso 2 de la migración (se corre en el servidor): carga el JSON exportado de Appwrite en la base de servidor/.env.
// Uso: node migracion/importar.mjs --archivo /ruta/appwrite-fng.json [--juntar] [--solo-contar]
//   --juntar       la base ya está en uso (arrancó desde cero): agrega lo viejo sin tocar lo nuevo (ver src/juntar.js)
//   --solo-contar  no escribe nada; dice qué pasaría
import { readFileSync } from 'node:fs'
import { crearEsquema, crearPool } from '../src/bd.js'
import { leerConfig } from '../src/config.js'
import { importar } from '../src/importar.js'
import { juntar } from '../src/juntar.js'

const i = process.argv.indexOf('--archivo')
const archivo = i > 0 ? process.argv[i + 1] : null
const soloContar = process.argv.includes('--solo-contar')
const modoJuntar = process.argv.includes('--juntar')
if (!archivo) { console.error('Uso: --archivo <appwrite-fng.json> [--juntar] [--solo-contar]'); process.exit(1) }

const cfg = leerConfig().mysql
await crearEsquema(cfg)
const pool = crearPool(cfg)
const n = (v) => String(v).padStart(6)
try {
  const datos = JSON.parse(readFileSync(archivo, 'utf8'))
  if (modoJuntar) {
    const r = await juntar(pool, datos, { soloContar })
    console.log(soloContar ? 'SOLO CONTAR (no se escribió nada)' : 'Juntado')
    for (const [t, v] of Object.entries(r.tablas)) console.log(`${t.padEnd(13)} archivo ${n(v.leidas)}   se agregan ${n(v.agregadas)}   base ${n(v.enBase)}`)
    console.log(`usuarios      archivo ${n(r.usuarios.leidos)}   se agregan ${n(r.usuarios.agregados)}   ya tenían cuenta nueva ${r.usuarios.yaExistian}`)
    if (r.usuarios.sinContrasena.length) console.log(`Sin contraseña recuperable (habrá que restablecerla): ${r.usuarios.sinContrasena.length}`)
    if (r.repetidos.length) {
      console.log(`\nCapturados en las dos bases (se quedó la captura nueva): ${r.repetidos.length}`)
      for (const x of r.repetidos) console.log(`  ${x.fecha}  ${x.nombre}`)
    }
  } else {
    const r = await importar(pool, datos, { soloContar })
    console.log(soloContar ? 'SOLO CONTAR (no se escribió nada)' : 'Importado')
    for (const [t, { leidas, enBase }] of Object.entries(r.tablas)) console.log(`${t.padEnd(13)} archivo ${n(leidas)}   base ${n(enBase)}`)
    console.log(`usuarios      archivo ${n(r.usuarios.leidos)}   base ${n(r.usuarios.enBase)}`)
    if (r.usuarios.sinContrasena.length) console.log(`Sin contraseña recuperable (habrá que restablecerla): ${r.usuarios.sinContrasena.length}`)
  }
} finally { await pool.end() }
