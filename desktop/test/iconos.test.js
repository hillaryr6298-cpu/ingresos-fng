import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const leer = (f) => readFileSync(new URL(`../build/${f}`, import.meta.url))
test('icon.png es de 512×512', () => {
  const b = leer('icon.png')
  assert.equal(b.subarray(1, 4).toString(), 'PNG')
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [512, 512])
})
test('icon.ico trae los 7 tamaños', () => {
  const b = leer('icon.ico')
  assert.equal(b.readUInt16LE(2), 1)
  const n = b.readUInt16LE(4)
  const tamanos = Array.from({ length: n }, (_, i) => b[6 + i * 16] || 256).sort((x, y) => x - y)
  assert.deepEqual(tamanos, [16, 24, 32, 48, 64, 128, 256])
})
