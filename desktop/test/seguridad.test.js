import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve, sep } from 'node:path'
import { archivoDelSitio, esUrlPermitida } from '../seguridad.js'

const OK = ['app://ingresos']
test('permite páginas de la app', () => {
  assert.equal(esUrlPermitida('app://ingresos/index.html', OK), true)
  assert.equal(esUrlPermitida('app://ingresos/', OK), true)
  assert.equal(esUrlPermitida('app://ingresos/index.html#/graficas', OK), true)
})
test('rechaza otros hosts, esquemas peligrosos y la API (se abre fuera)', () => {
  for (const u of ['app://otro/', 'app://ingresos.evil/', 'app://x@ingresos/', 'https://fng.proplastic.com.mx/', 'http://ingresos/', 'https://evil.com/app://ingresos',
    'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'no es url', ''])
    assert.equal(esUrlPermitida(u, OK), false, u)
})
test('con orígenes https sigue funcionando como antes', () => {
  assert.equal(esUrlPermitida('https://sitio.github.io/x', ['https://sitio.github.io']), true)
  assert.equal(esUrlPermitida('https://sitio.github.io:8443/', ['https://sitio.github.io']), false)
})

const RAIZ = resolve('/tmp/sitio')
test('archivoDelSitio: rutas normales y la raíz a index.html', () => {
  assert.equal(archivoDelSitio(RAIZ, 'app://ingresos/'), join(RAIZ, 'index.html'))
  assert.equal(archivoDelSitio(RAIZ, 'app://ingresos/index.html?x=1#/ingresos'), join(RAIZ, 'index.html'))
  assert.equal(archivoDelSitio(RAIZ, 'app://ingresos/assets/index-abc.js'), join(RAIZ, 'assets', 'index-abc.js'))
  assert.equal(archivoDelSitio(RAIZ, 'app://ingresos/graficas'), join(RAIZ, 'index.html'))
})
test('archivoDelSitio: nunca sale de la carpeta', () => {
  const dentro = (r) => r === null || r.startsWith(RAIZ + sep)
  for (const u of ['app://ingresos/../secreto.txt', 'app://ingresos/%2e%2e/secreto.txt', 'app://ingresos/assets/%2e%2e%2f%2e%2e%2f%2e%2e%2fx.js',
    'app://ingresos/..%2f..%2f..%2fwindows%2fwin.ini', 'app://ingresos/%2e%2e%2f%2e%2e%2fsecreto.txt'])
    assert.ok(dentro(archivoDelSitio(RAIZ, u)), u)
  for (const u of ['app://ingresos/..%5c..%5cx.js', 'app://ingresos/%00.js', 'app://otro/index.html', 'https://ingresos/index.html', 'app://ingresos/%E0%A4%A.js'])
    assert.equal(archivoDelSitio(RAIZ, u), null, u)
})
