// A true trap in a true module: the host tells it again at each call, a report can still go out, and the time machine brings the game back. Use the Kite build.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { withPast } from '../../host/past.js'
import { loadGame } from '../../host/wasm.js'
import { root } from '../lib/files.mjs'
import { noGpu } from '../lib/nogpu.mjs'
import { createSession } from '../lib/session.mjs'

const game = withPast(await loadGame(readFileSync(join(root, 'dist/kite/game.wasm')), noGpu))
game.open(1, 1, [844, 390, 1, 0, 0, 0, 0])
game.step(90)
const before = game.hash(), dead = game.exports, { blood_alloc, blood_free } = dead
const at = blood_alloc(32, 16)
blood_free(at, 32)
assert.throws(() => blood_free(at, 32), WebAssembly.RuntimeError) // Blood stops at memory that comes back two times.
assert.throws(() => game.step(1), /^Error: Blood trap/)
assert.equal(game.stopped(), true)
game.result(1, new ArrayBuffer(16)) // A late answer of the GPU is no second error.
for (const late of [() => game.step(1), () => game.pace(), () => game.keep(), () => game.snapshot(), () => blood_alloc(8, 16)]) assert.throws(late)
game.result(1, new ArrayBuffer(16))
game.past.seek(game.past.end())
assert.equal(game.stopped(), false)
assert.equal(game.hash(), before)
assert.notEqual(game.exports, dead) // A new instance: the stack pointer of the old one stays where the trap left it, and some thousand traps would use the stack up.
game.past.resume()
assert.equal(game.past.first(), 0) // The late answer did not take the past away.
game.step(60)
assert.equal(game.ticks(), 150)
// The memory of a new instance grows to the largest copy, also when an older and smaller one comes first.
game.exports.blood_alloc(20 << 20, 16)
game.step(120)
const late = game.hash(), again = game.exports.blood_alloc(32, 16)
game.exports.blood_free(again, 32)
assert.throws(() => game.exports.blood_free(again, 32), WebAssembly.RuntimeError)
assert.throws(() => game.step(1), /^Error: Blood trap/)
for (const tick of [60, 270]) assert.equal(game.past.seek(tick), tick)
assert.equal(game.hash(), late)
console.log('a trap ends the game, and the past brings it back')

// A session goes back in the same way, and its next command works.
let exports
const { instantiate } = WebAssembly
WebAssembly.instantiate = async (...values) => { const made = await instantiate.call(WebAssembly, ...values); exports = (made.instance ?? made).exports; return made }
const session = await createSession({ game: 'kite', built: true })
WebAssembly.instantiate = instantiate
session.do({ text: '90 idle' })
const mine = exports.blood_alloc(32, 16)
exports.blood_free(mine, 32)
assert.throws(() => exports.blood_free(mine, 32), WebAssembly.RuntimeError)
assert.throws(() => session.do({ text: '10 idle' }), /Blood trap[^]*The run is now at tick 90\./)
assert.equal(session.do({ text: '10 idle' }).tick, 100)
console.log('a session goes on after a trap')
