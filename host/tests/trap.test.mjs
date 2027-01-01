// A module of Blood refuses each call after a trap. The page must tell the first trap, and a late answer of the GPU must not be a second error.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadGame } from '../wasm.js'

/** A module that stops in `nullblood_step` with `error`, and after that in each call, as Blood 0.0.30 does. */
function stopping(calls, error = new WebAssembly.RuntimeError('unreachable')) {
  const memory = new WebAssembly.Memory({ initial: 1 })
  new Uint32Array(memory.buffer, 64, 2).set([4, 17])
  let dead = false
  const call = (name, answer) => () => {
    calls.push(name)
    if (dead ||= name === 'nullblood_step') throw calls.filter((c) => c === 'nullblood_step').length > 1 || name !== 'nullblood_step' ? new WebAssembly.RuntimeError('unreachable') : error
    return answer
  }
  const names = ['open', 'step', 'state', 'input', 'ticks', 'result', 'recall', 'keep']
  return { memory, blood_alloc: call('blood_alloc', 1024), blood_free: call('blood_free'), __blood_last_trap_ptr: () => 64, ...Object.fromEntries(names.map((n) => [`nullblood_${n}`, call(`nullblood_${n}`, 0n)])) }
}

test('after a trap each call tells the first trap, and none goes into the module', async (t) => {
  const calls = []
  t.mock.method(WebAssembly, 'instantiate', async () => ({ instance: { exports: stopping(calls) } }))
  const game = await loadGame(new Uint8Array(), () => {})
  game.open(1, 0, [1, 1, 1, 0, 0, 0, 0])
  game.result(3, new ArrayBuffer(8))
  assert.ok(calls.includes('nullblood_result'))
  const first = /^Error: Blood trap: index out of bounds, expression 17/
  assert.throws(() => game.step(1), first)
  calls.length = 0
  for (const late of [() => game.step(1), () => game.ticks(), () => game.keep(), () => game.snapshot(), () => game.recall('best=1'), () => game.open(1, 0, [1, 1, 1, 0, 0, 0, 0])]) assert.throws(late, first)
  game.result(3, new ArrayBuffer(8))
  assert.deepEqual(calls, [])
  game.close()
})

test('calls that are too deep end the game too, and a later call tells it again', async (t) => {
  t.mock.method(WebAssembly, 'instantiate', async () => ({ instance: { exports: stopping([], new RangeError('Maximum call stack size exceeded')) } }))
  const game = await loadGame(new Uint8Array(), () => {})
  game.open(1, 0, [1, 1, 1, 0, 0, 0, 0])
  assert.equal(game.stopped(), false)
  assert.throws(() => game.step(1), /too deep/)
  assert.equal(game.stopped(), true)
  assert.throws(() => game.ticks(), /too deep/)
})

test('an error of the page in the middle of a call comes after the call, and the game goes on', async (t) => {
  let env
  t.mock.method(WebAssembly, 'instantiate', async (_, imports) => {
    ({ env } = imports)
    const exports = stopping([])
    exports.nullblood_step = () => env.nullblood_sound(0, 0, 0, 0)
    return { instance: { exports } }
  })
  const game = await loadGame(new Uint8Array(), () => {}, () => { throw Error('no sound here') })
  game.open(1, 0, [1, 1, 1, 0, 0, 0, 0])
  assert.throws(() => game.step(1), /no sound here/)
  assert.equal(game.stopped(), false)
  assert.equal(game.ticks(), 0)
})
