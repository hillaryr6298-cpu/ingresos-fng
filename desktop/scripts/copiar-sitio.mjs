// Copia las pantallas construidas (../dist, de `npm run build` en la raíz) a desktop/sitio, que va dentro del instalador.
import { cpSync, existsSync, rmSync } from 'node:fs'

const origen = new URL('../../dist/', import.meta.url)
const destino = new URL('../sitio/', import.meta.url)
if (!existsSync(new URL('index.html', origen))) {
  console.error('No existe dist/index.html: corra antes "npm run build" en la raíz del proyecto.')
  process.exit(1)
}
rmSync(destino, { recursive: true, force: true })
cpSync(origen, destino, { recursive: true })
console.log('Pantallas copiadas a desktop/sitio')
