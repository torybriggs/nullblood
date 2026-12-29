// node --test host/tests/wgsl.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { shaderFault } from '../../tools/lib/wgsl.mjs'

const say = (line) => `shader "scene" 454:18 error: unresolved value 'x'\n    ${line}`

test('a shader fault names the Blood file and its line, one time', () => {
  const lines = readFileSync(new URL('../../engine/r3d/pass_scene.blood', import.meta.url), 'utf8').split('\n')
  const n = lines.findIndex((l) => l.trim().length > 40 && lines.filter((o) => o.trim() === l.trim()).length === 1)
  const e = shaderFault([say(lines[n].trim()), say(lines[n].trim()), 'command 8: object 633 does not exist'], ['engine'])
  assert.equal(e.message, `A shader does not compile:\n  engine/r3d/pass_scene.blood:${n + 1}: unresolved value 'x'\n    ${lines[n].trim()}`)
  assert.equal(e.stack, e.message)
})

test('a line that no file has gives the name of the shader, and another fault stays', () => {
  assert.match(shaderFault([say('let no_file_has_this = 1;')], ['engine']).message, /shader "scene": unresolved value/)
  assert.equal(shaderFault(['command 8: object 633 does not exist']), undefined)
})
