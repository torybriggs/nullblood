// A published game has no function names: its report of a trap has numbers, and `tools/names` turns them into names.
import test from 'node:test'
import assert from 'node:assert/strict'
import { placesOf } from '../wasm.js'
import { functionNames, readable } from '../../tools/lib/names.mjs'

const hash = '0123456789abcdef0123456789abcdef'
// One function that traps, with the export `a` and the name `blood$game.step$<hash>`.
const text = (s) => [s.length, ...Buffer.from(s)], part = (kind, bytes) => [kind, bytes.length, ...bytes]
const module = (...more) => Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, ...part(1, [1, 96, 0, 0]), ...part(3, [1, 0]), ...part(7, [1, ...text('a'), 0, 0]), ...part(10, [1, 3, 0, 0, 11]), ...more])
const names = part(0, [...text('name'), ...part(1, [1, 0, ...text(`blood$game.step$${hash}`)])])
const stack = (bytes) => { try { new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.a() } catch (e) { return e.stack } }

test('a trap names its function, and without names it gives the number', () => {
  assert.deepEqual(placesOf(stack(module(...names))), ['game.step'])
  const [place, ...rest] = placesOf(stack(module()))
  assert.match(place, /^function 0 at 0x[0-9a-f]+$/)
  assert.deepEqual(rest, [])
  assert.match(readable(`in ${place}`, functionNames(module(...names))), /^in game\.step at 0x/)
})

test('the stack of Safari has numbers without a place', () => {
  assert.deepEqual(placesOf('49@wasm-function[49]\n352@wasm-function[352]\nopen@https://name.example/host/wasm.js:45:20'), ['function 49', 'function 352'])
})

test('a module without names gives none, and a number without a name stays', () => {
  assert.deepEqual(functionNames(module()), [])
  assert.equal(readable('in function 7 at 0x1a', []), 'in function 7 at 0x1a')
})
