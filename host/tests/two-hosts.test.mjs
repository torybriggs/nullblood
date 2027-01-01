// The browser host and the desktop host in `native/` obey one contract. This test reads the source of both, so it needs no build and no GPU.
// A new command, call or signal in one host fails here until the other host has it. `native/check` compares what the two hosts do with a game.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const all = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].sort()
const folder = (path, end) => readdirSync(new URL(`../../${path}`, import.meta.url)).filter((f) => f.endsWith(end)).map((f) => read(path + f)).join('\n')
const desktop = folder('native/src/', '.c')

test('each command for the GPU is in both hosts', () => {
  const web = all(read('host/gpu.js'), /\bcase (\d+):/g), native = read('native/src/gpu.c'), known = all(native, /\bcase (\d+):/g)
  assert.ok(web.length > 25)
  assert.deepEqual(web.filter((op) => !known.includes(op)), [])
  const operands = native.match(/OPERANDS\[\d+\] = \{([^}]+)\}/)[1].split(',')
  assert.equal(operands.length, Math.max(...known) + 1, 'OPERANDS in native/src/gpu.c has one number for each command')
})

test('the desktop host takes the commands of `Paintings.load` and `free` also in a pass, as the browser does', () => {
  const native = read('native/src/gpu.c')
  for (const op of [2, 32, 34, 36, 37]) {
    const body = native.split(new RegExp(`\\bcase ${op}:\\s`))[1].split(/\bcase \d+:/)[0]
    assert.doesNotMatch(body, /UPLOAD\(\)|!render && !compute/, `command ${op}`)
  }
})

test('each call between the host and a game is in both hosts', () => {
  const calls = all(read('host/wasm.js'), /\be\.nullblood_(\w+)/g).filter((name) => !name.startsWith('link_') && !['skins', 'debug'].includes(name)) // Only in the browser: a match of two devices, the number of figures in the record of a visit, and for now the debug menu.
  assert.ok(calls.length > 15)
  const known = all(read('native/src/game.c'), /X\(\w+, (\w+),/g)
  assert.deepEqual(calls.filter((name) => !known.includes(name)), [])
  const given = all(read('host/wasm.js'), /^ {4}(nullblood_\w+)[(:]/gm)
  assert.ok(given.length > 3)
  assert.deepEqual(given.filter((name) => !read('native/glue/glue.c').includes(name)), [])
})

test('a contact has the same values in both hosts, and the desktop host knows the mouse', () => {
  const count = (text) => text.split(',').length
  const web = read('host/wasm.js').match(/e\.nullblood_pointer\(([^)]+)\)/)[1], native = read('native/src/game.c').match(/X\(void, pointer, \(([^)]+)\)/)[1]
  assert.equal(count(web), count(native))
  assert.match(read('native/src/input.c'), /game_pointer\(.*, id == MOUSE\)/)
})

test('each signal of the player and each optional part of the GPU has the same name and place', () => {
  const web = read('host/input.js')
  const signals = all(web, /(?:pulse|motion)\(['"]:?(\w+)/g).filter((name) => name !== 'Escape') // The browser takes Escape for its full screen and gives it back.
  assert.ok(signals.length > 1)
  assert.deepEqual(signals.filter((name) => !desktop.includes(`":${name}"`) && !desktop.includes(`motion("${name}"`)), [])
  const buttons = web.match(/const BUTTONS = \[([^\]]+)\]/)[1].match(/\w+/g)
  const names = [...buttons, ...buttons.slice(12).map((name) => `Cross${name}`)] // The cross comes again at the end, with no stick.
  for (const pad of ['Pad', 'Pad2']) assert.ok(desktop.includes(`{${names.map((name) => `"${pad}${name}"`).join(', ')}}`), 'PAD_KEYS in native/src/input.c has the order of BUTTONS')
  const plain = (name) => name.replace(/\W/g, '').toLowerCase()
  const features = read('host/main.js').match(/const FEATURES = \[([^\]]+)\]/)[1].split(',').map(plain)
  assert.deepEqual(all(desktop.match(/optional\[\] = \{([^}]+)\}/)[1], /WGPUFeatureName_(\w+)/g).map(plain).sort(), features.toSorted())
})
