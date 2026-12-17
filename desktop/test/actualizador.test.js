import test from 'node:test'
import assert from 'node:assert/strict'
import { crearActualizador } from '../actualizador.js'

function armar({ resultado = { updateInfo: { version: '1.0.0' } }, respuesta = true, falla = false, actual = '1.0.0' } = {}) {
  const llamadas = []
  const autoUpdater = {
    autoDownload: true, currentVersion: { version: actual },
    checkForUpdates: async () => { llamadas.push('check'); if (falla) throw new Error('red'); return resultado },
    downloadUpdate: async () => { llamadas.push('download') },
    quitAndInstall: () => { llamadas.push('install') },
  }
  const preguntas = [], avisos = []
  const a = crearActualizador({ autoUpdater, preguntar: async (x) => { preguntas.push(x); return respuesta }, avisar: (m) => avisos.push(m) })
  return { a, autoUpdater, llamadas, preguntas, avisos }
}

test('deja autoDownload en false', () => assert.equal(armar().autoUpdater.autoDownload, false))
test('sin versión nueva y no manual: ni avisa ni pregunta', async () => {
  const t = armar(); await t.a.buscar(false)
  assert.deepEqual([t.preguntas.length, t.avisos.length], [0, 0])
})
test('sin versión nueva y manual: avisa que está al día', async () => {
  const t = armar(); await t.a.buscar(true)
  assert.equal(t.avisos.length, 1); assert.match(t.avisos[0], /actualizad/i)
})
test('versión nueva y se acepta: descarga y luego instala', async () => {
  const t = armar({ resultado: { updateInfo: { version: '1.1.0' } }, respuesta: true }); await t.a.buscar(false)
  assert.deepEqual(t.llamadas, ['check', 'download', 'install']); assert.equal(t.preguntas[0].version, '1.1.0')
})
test('versión nueva y se rechaza: no descarga ni vuelve a molestar en la sesión', async () => {
  const t = armar({ resultado: { updateInfo: { version: '1.1.0' } }, respuesta: false })
  await t.a.buscar(false); await t.a.buscar(false)
  assert.deepEqual(t.llamadas, ['check', 'check']); assert.equal(t.preguntas.length, 1)
})
test('una búsqueda manual vuelve a preguntar aunque se haya rechazado', async () => {
  const t = armar({ resultado: { updateInfo: { version: '1.1.0' } }, respuesta: false })
  await t.a.buscar(false); await t.a.buscar(true); assert.equal(t.preguntas.length, 2)
})
test('error de red: avisa solo si es manual', async () => {
  const a = armar({ falla: true }); await a.a.buscar(false); assert.equal(a.avisos.length, 0)
  const b = armar({ falla: true }); await b.a.buscar(true); assert.equal(b.avisos.length, 1)
})
