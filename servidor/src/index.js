// Arranque del servicio: escucha solo en 127.0.0.1 (nginx de CloudPanel le pasa las peticiones de https://fng.proplastic.com.mx).
import { createServer } from 'node:http'
import { crearAcceso } from './acceso.js'
import { crearApp } from './app.js'
import { crearPool } from './bd.js'
import { leerConfig } from './config.js'

const cfg = leerConfig()
if (!cfg.mysql.user || !cfg.mysql.password) {
  console.error('Faltan MYSQL_USER y MYSQL_PASSWORD en servidor/.env')
  process.exit(1)
}
const pool = crearPool(cfg.mysql)
const servidor = createServer(crearApp({ pool, acceso: crearAcceso(pool), origenes: cfg.origenes }))
servidor.requestTimeout = 60_000
servidor.listen(cfg.puerto, '127.0.0.1', () => console.log(`Ingresos FNG escuchando en 127.0.0.1:${cfg.puerto}`))

const salir = () => servidor.close(() => pool.end().finally(() => process.exit(0)))
process.on('SIGTERM', salir)
process.on('SIGINT', salir)
