import test from 'node:test'
import assert from 'node:assert/strict'
import { withPast } from '../past.js'

/** A game in 64 KiB: word 0 is the tick, and each key press adds the tick to word 5000. Word 9000 is the clock of the picture. */
function counter() {
  const memory = { buffer: new ArrayBuffer(65536) }
  const words = () => new Int32Array(memory.buffer)
  let steps = 0
  return {
    exports: { memory }, steps: () => steps, words,
    open() { words().fill(0) }, draw() { words()[9000]++ },
    ticks: () => words()[0],
    key(code, down) { if (down) words()[5000] = words()[5000] * 31 + words()[0] | 0 },
    pointer() {}, tune() {}, result() {}, resize() {},
    step(n) { steps += n; words()[0] += n },
    frame() { this.step(1); this.draw() },
    snapshot: () => ({ input: { down: ['Space'], pointers: [], named: [], width: 1, height: 1 } }),
  }
}

function play(options) {
  const plain = counter()
  const game = withPast(plain, { every: 10, ...options })
  game.open()
  const seen = []
  for (let t = 0; t < 95; t++) {
    seen.push(plain.words()[5000])
    if (t % 7 === 0) game.key('Space', true)
    if (t % 7 === 3) game.key('Space', false)
    game.frame(1 / 60)
  }
  return { plain, game, seen, past: game.past }
}

test('each tick of the past has the state that it had', () => {
  const { plain, past, seen } = play()
  for (const t of [94, 3, 50, 49, 51, 1, 60, 94]) {
    const before = plain.steps()
    assert.equal(past.seek(t), t)
    assert.equal(plain.words()[5000], seen[t])
    assert.ok(plain.steps() - before < 10)
  }
})

test('a motion of the mouse does nothing while the bar holds the game', () => {
  const { game, past } = play()
  past.hold(42)
  game.frame(1 / 60)
  const count = past.events().length
  game.key(':wheel=1', true)
  assert.equal(past.events().length, count)
  past.resume()
  game.key(':wheel=1', true)
  assert.deepEqual(past.events().at(-1), [42, ':wheel=1', true])
})

test('play continues from the released tick, with no key down and without the later copies', () => {
  const { plain, game, past, seen } = play()
  past.hold(42)
  game.frame(1 / 60)
  assert.equal(plain.ticks(), 42)
  past.resume()
  assert.deepEqual(past.events().at(-1), [42, 'Space', false])
  game.step(30)
  assert.equal(past.end(), 72)
  past.seek(20)
  assert.equal(plain.words()[5000], seen[20])
  past.seek(72)
  assert.equal(plain.ticks(), 72)
})

test('copies share the pages that did not change, and the oldest go away above the limit', () => {
  const { past } = play()
  const { marks, bytes } = past.stats()
  assert.equal(marks, 10)
  assert.ok(bytes < 65536 + 9 * 3 * 4096 + 1, String(bytes))
  const small = play({ limit: 90000 }).past
  assert.ok(small.first() > 0 && small.stats().bytes <= 90000)
  small.seek(0)
})

test('a change of the GPU objects starts the past again, and an upload comes back', () => {
  const plain = counter(), written = []
  const game = withPast(plain, { every: 10, decoder: { write: (id, at, page) => written.push([id, at, page[0]]) } })
  game.open()
  game.past.upload(7, 0, new Uint8Array([5, 0, 0, 0]))
  game.frame(0)
  for (let i = 0; i < 20; i++) game.frame(0)
  game.past.upload(7, 0, new Uint8Array([6, 0, 0, 0]))
  game.past.seek(4)
  assert.deepEqual(written, [[7, 0, 5]])
  game.past.resume()
  game.past.change(8)
  game.frame(0)
  assert.equal(game.past.first(), 5)
})

test('a buffer that grows on the GPU keeps its uploads, and what a shader wrote stays', () => {
  const plain = counter(), written = []
  const game = withPast(plain, { every: 10, decoder: { write: (id, at, words) => written.push([id, at, ...words]) } })
  const upload = (id, at, ...words) => game.past.upload(id, at, new Uint8Array(new Int32Array(words).buffer))
  game.open()
  upload(7, 0, 1, 2, 3)
  game.past.copied(7, 0, 9, 0, 12)
  game.past.copied(5, 0, 9, 0, 12) // A shader filled this one, so its bytes are not known.
  game.past.change(7)
  upload(9, 20, 5)
  for (let i = 0; i < 21; i++) game.frame(0)
  upload(9, 4, 8)
  upload(9, 20, 6)
  game.past.seek(4)
  assert.deepEqual(written, [[9, 4, 2, 3, 0, 0, 5]])
})
