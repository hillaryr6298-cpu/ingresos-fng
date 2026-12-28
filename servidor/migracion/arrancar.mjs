// Arranca la base desde cero (en el servidor): catálogos iniciales y, si se dan, la primera cuenta de administrador.
// Lo llama despliegue/crear-admin.sh, que pide los datos sin mostrarlos. Se puede repetir.
// Datos del administrador por variables de entorno: FNG_ADMIN_EMAIL, FNG_ADMIN_NOMBRE, FNG_ADMIN_PASSWORD.
import { crearAcceso } from '../src/acceso.js'
import { crearAdmin, sembrarCatalogos } from '../src/arranque.js'
import { crearEsquema, crearPool } from '../src/bd.js'
import { leerConfig } from '../src/config.js'

const cfg = leerConfig().mysql
await crearEsquema(cfg)
const pool = crearPool(cfg)
try {
  const { nuevos } = await sembrarCatalogos(pool)
  console.log(`Catálogos iniciales: ${nuevos} nuevos.`)
  const email = process.env.FNG_ADMIN_EMAIL
  if (email) {
    const { id } = await crearAdmin(pool, crearAcceso(pool), { email, nombre: process.env.FNG_ADMIN_NOMBRE, password: process.env.FNG_ADMIN_PASSWORD })
    console.log(`Administrador creado (${id}). Ya puede entrar con ese correo.`)
  }
} catch (e) {
  const mensajes = { 'Password must not include personal data.': 'La contraseña no puede llevar partes del nombre ni del correo.',
    'Password has been exposed in a data breach.': 'Esa contraseña aparece en filtraciones conocidas; elija otra.' }
  console.error(e.code === 409 ? 'Ya existe una cuenta con ese correo.' : (mensajes[e.message] ?? e.message))
  process.exitCode = 1
} finally { await pool.end() }
