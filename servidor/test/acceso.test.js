import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { crearAcceso } from '../src/acceso.js'
import { basePrueba } from './ayuda.js'

let bd, reloj, filtradas, acc
before(async () => {
  bd = await basePrueba('acceso')
  reloj = new Date('2026-12-28T12:00:00Z')
  filtradas = new Set(['Password1234567'])
  // Falso de Have I Been Pwned: responde por prefijo de SHA-1 como la API real.
  const fetch = async (url) => {
    const prefijo = url.split('/').pop()
    const lineas = [...filtradas].map((p) => createHash('sha1').update(p).digest('hex').toUpperCase())
      .filter((h) => h.startsWith(prefijo)).map((h) => `${h.slice(5)}:42`)
    return { ok: true, text: async () => [...lineas, '0000000000000000000000000000000000A:1'].join('\r\n') }
  }
  acc = crearAcceso(bd.pool, { fetch, ahora: () => reloj })
})
after(async () => { await bd.cerrar() })

const PASS = 'Cielo-Rojo-Verde-42'

test('crear usuario: correo repetido → 409', async () => {
  const u = await acc.users.create({ userId: 'u1', email: 'ana@fng.mx', password: PASS, name: 'Ana Pérez' })
  assert.deepEqual(u, { $id: 'u1', email: 'ana@fng.mx', name: 'Ana Pérez' })
  await assert.rejects(acc.users.create({ userId: 'u2', email: 'ana@fng.mx', password: PASS, name: 'Otra' }), { code: 409 })
})

test('política: rechaza contraseñas filtradas y con datos personales (mensajes que entiende errorPolitica)', async () => {
  await assert.rejects(acc.users.create({ userId: 'u3', email: 'luis@fng.mx', password: 'Password1234567', name: 'Luis' }), (e) => e.code === 400 && /exposed/i.test(e.message))
  await assert.rejects(acc.users.updatePassword({ userId: 'u1', password: 'mi-clave-ana@fng.mx' }), (e) => e.code === 400 && /personal/i.test(e.message))
  await assert.rejects(acc.users.updatePassword({ userId: 'u1', password: 'PerezPerez-2026' }), (e) => e.code === 400 && /personal/i.test(e.message))
})

test('si Have I Been Pwned no responde, la contraseña se acepta', async () => {
  const sinRed = crearAcceso(bd.pool, { fetch: async () => { throw new Error('sin red') }, ahora: () => reloj })
  await sinRed.users.create({ userId: 'u9', email: 'red@fng.mx', password: 'Password1234567', name: 'Red' })
})

test('inicio de sesión: token válido; contraseña mala → 401', async () => {
  const s = await acc.iniciarSesion({ email: 'ANA@fng.mx ', password: PASS, ip: '1.1.1.1' })
  assert.match(s.token, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(await acc.validarToken(s.token), 'u1')
  await assert.rejects(acc.iniciarSesion({ email: 'ana@fng.mx', password: 'mala-mala-mala', ip: '1.1.1.1' }), { code: 401 })
  assert.equal(await acc.validarToken('inventado'), null)
  const [[fila]] = await bd.pool.query('SELECT COUNT(*) n FROM sesiones WHERE token_hash = ?', [s.token])
  assert.equal(fila.n, 0, 'el token no se guarda en claro')
})

test('máximo 3 sesiones: la cuarta cierra la más vieja', async () => {
  await acc.users.deleteSessions({ userId: 'u1' })
  const ts = []
  for (let i = 0; i < 4; i++) { reloj = new Date(reloj.getTime() + 1000); ts.push((await acc.iniciarSesion({ email: 'ana@fng.mx', password: PASS, ip: '2.2.2.2' })).token) }
  assert.equal(await acc.validarToken(ts[0]), null)
  for (const t of ts.slice(1)) assert.equal(await acc.validarToken(t), 'u1')
})

test('desactivar, cambiar contraseña y cerrar sesiones invalidan el token; la sesión vence al año', async () => {
  const s = await acc.iniciarSesion({ email: 'ana@fng.mx', password: PASS, ip: '3.3.3.3' })
  await acc.users.updateStatus({ userId: 'u1', status: false })
  assert.equal(await acc.validarToken(s.token), null)
  await assert.rejects(acc.iniciarSesion({ email: 'ana@fng.mx', password: PASS, ip: '3.3.3.3' }), { code: 401 })
  await acc.users.updateStatus({ userId: 'u1', status: true })
  const s2 = await acc.iniciarSesion({ email: 'ana@fng.mx', password: PASS, ip: '3.3.3.3' })
  await acc.users.deleteSessions({ userId: 'u1' })
  assert.equal(await acc.validarToken(s2.token), null)
  const s3 = await acc.iniciarSesion({ email: 'ana@fng.mx', password: PASS, ip: '3.3.3.3' })
  await acc.cerrarSesion(s3.token)
  assert.equal(await acc.validarToken(s3.token), null)
  const s4 = await acc.iniciarSesion({ email: 'ana@fng.mx', password: PASS, ip: '3.3.3.3' })
  const antes = reloj
  reloj = new Date(reloj.getTime() + 366 * 24 * 3600 * 1000)
  assert.equal(await acc.validarToken(s4.token), null)
  reloj = antes
})

test('cambiar contraseña y correo; verificarPassword', async () => {
  await acc.users.updatePassword({ userId: 'u1', password: 'Nueva-Clave-Larga-77' })
  assert.equal(await acc.verificarPassword('ana@fng.mx', 'Nueva-Clave-Larga-77'), true)
  assert.equal(await acc.verificarPassword('ana@fng.mx', PASS), false)
  await acc.users.updateEmail({ userId: 'u1', email: 'ana.p@fng.mx' })
  assert.equal(await acc.verificarPassword('ana.p@fng.mx', 'Nueva-Clave-Larga-77'), true)
  await assert.rejects(acc.users.updateEmail({ userId: 'u1', email: 'red@fng.mx' }), { code: 409 })
})

test('hash importado de Appwrite (argon2) sigue sirviendo', async () => {
  const { hash } = await import('@node-rs/argon2')
  const h = await hash('Clave-De-Appwrite-1', { memoryCost: 7168, timeCost: 5, parallelism: 1 })
  await bd.pool.query("INSERT INTO usuarios (id, email, nombre, hash, algoritmo, estado) VALUES ('ap1', 'vieja@fng.mx', 'Vieja', ?, 'argon2', 1)", [h])
  assert.ok((await acc.iniciarSesion({ email: 'vieja@fng.mx', password: 'Clave-De-Appwrite-1', ip: '4.4.4.4' })).token)
})

test('demasiados intentos fallidos → 429 aunque después ponga la correcta', async () => {
  await acc.users.create({ userId: 'u5', email: 'beto@fng.mx', password: PASS, name: 'Beto' })
  for (let i = 0; i < 10; i++) await assert.rejects(acc.iniciarSesion({ email: 'beto@fng.mx', password: 'equivocada-' + i, ip: '5.5.5.5' }), { code: 401 })
  await assert.rejects(acc.iniciarSesion({ email: 'beto@fng.mx', password: PASS, ip: '5.5.5.5' }), { code: 429 })
  reloj = new Date(reloj.getTime() + 16 * 60 * 1000)
  assert.ok((await acc.iniciarSesion({ email: 'beto@fng.mx', password: PASS, ip: '5.5.5.5' })).token)
})

test('borrar usuario quita también sus sesiones', async () => {
  const s = await acc.iniciarSesion({ email: 'beto@fng.mx', password: PASS, ip: '6.6.6.6' })
  await acc.users.delete({ userId: 'u5' })
  assert.equal(await acc.validarToken(s.token), null)
})
