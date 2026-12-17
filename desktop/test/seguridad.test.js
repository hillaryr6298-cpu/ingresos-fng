import test from 'node:test'
import assert from 'node:assert/strict'
import { esUrlPermitida } from '../seguridad.js'

const OK = ['https://sitio.github.io']
test('permite páginas del mismo origen https', () => {
  assert.equal(esUrlPermitida('https://sitio.github.io/x', OK), true)
  assert.equal(esUrlPermitida('https://sitio.github.io/', OK), true)
  assert.equal(esUrlPermitida('https://sitio.github.io/ingresos/#/graficas', OK), true)
})
test('rechaza subdominios engañosos, http y esquemas peligrosos', () => {
  for (const u of ['https://sitio.github.io.evil.com', 'https://evil.com/https://sitio.github.io', 'https://sitio.github.io@evil.com/', 'http://sitio.github.io',
    'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'https://otro.github.io/', 'no es url', ''])
    assert.equal(esUrlPermitida(u, OK), false, u)
})
test('el puerto distinto es otro origen', () => assert.equal(esUrlPermitida('https://sitio.github.io:8443/', OK), false))
