// Empaqueta (esbuild) y despliega la Function `api`. Uso: APPWRITE_API_KEY=... APPWRITE_PROJECT=... node appwrite/deploy-functions.mjs
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { InputFile } from 'node-appwrite/file'
import { FUNCION, cliente } from './cliente.mjs'

const { fn } = cliente()
const RAIZ = resolve(import.meta.dirname, 'functions')
const TMP = resolve(import.meta.dirname, '.build')
const SCOPES = ['rows.read', 'rows.write', 'users.read', 'users.write', 'sessions.write']
const FUENTE = 'api'     // directorio con el código; los demás son módulos que enruta (plan Free: máx. 2 Functions por proyecto)
const NOMBRE = FUNCION   // id de la Function en Appwrite (por defecto `ingresos-api`)
const runtime = process.env.APPWRITE_RUNTIME ?? 'node-22'
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

rmSync(TMP, { recursive: true, force: true })
const dir = join(TMP, NOMBRE)
mkdirSync(dir, { recursive: true })
await build({
  entryPoints: [join(RAIZ, FUENTE, 'src/main.js')], outfile: join(dir, 'main.js'), bundle: true, platform: 'node', format: 'esm',
  target: 'node22', minify: false, legalComments: 'none',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
})
writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: NOMBRE, type: 'module', main: 'main.js' }))
const tar = join(TMP, `${NOMBRE}.tar.gz`)
execFileSync('tar', ['-czf', tar, '-C', dir, '.'])

const base = { functionId: NOMBRE, name: NOMBRE, runtime, execute: ['users'], entrypoint: 'main.js', commands: '', scopes: SCOPES, timeout: 30, enabled: true, logging: true }
try { await fn.get({ functionId: NOMBRE }); await fn.update(base) } catch (e) { if (e.code !== 404) throw e; await fn.create(base) }
const dep = await fn.createDeployment({ functionId: NOMBRE, code: InputFile.fromPath(tar, `${NOMBRE}.tar.gz`), activate: true, entrypoint: 'main.js' })
for (let i = 0; i < 120; i++) {
  const d = await fn.getDeployment({ functionId: NOMBRE, deploymentId: dep.$id })
  if (d.status === 'ready') { console.log('✔', NOMBRE, 'ready'); break }
  if (d.status === 'failed') throw new Error(`Deployment fallido\n${d.buildLogs}`)
  await dormir(2000)
}
rmSync(TMP, { recursive: true, force: true })
