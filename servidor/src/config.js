import { existsSync, readFileSync } from 'node:fs'

/** Lee `KEY=valor` de un archivo .env (sin comillas especiales). Las variables del entorno ganan. */
export function leerConfig(ruta = process.env.FNG_ENV ?? new URL('../.env', import.meta.url)) {
  const archivo = {}
  if (existsSync(ruta)) {
    for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea)
      if (m) archivo[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
    }
  }
  const v = (k, def) => process.env[k] ?? archivo[k] ?? def
  return {
    mysql: { host: v('MYSQL_HOST', '127.0.0.1'), port: Number(v('MYSQL_PORT', 3306)), socket: v('MYSQL_SOCKET'), user: v('MYSQL_USER'), password: v('MYSQL_PASSWORD'), database: v('MYSQL_DATABASE', 'ingresos_fng') },
    puerto: Number(v('PUERTO', 3220)),
    origenes: v('ORIGENES', 'app://ingresos').split(',').map((s) => s.trim()).filter(Boolean),
  }
}
