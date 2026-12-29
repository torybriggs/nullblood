// The caught player of tools/hunt: a small world with a pit that nobody can leave, a room that is small for all, and an open field.
import assert from 'node:assert/strict'
import { luck, outside, play } from './hunt.mjs'

/** A line of 1000 m. A player in the pit moves, but stays in it. */
function line(pit, end) {
  const w = { x: 0 }, down = new Set()
  return {
    key: (code, on) => { on ? down.add(code) : down.delete(code) },
    step: (n) => { const [low, high] = w.x >= pit && w.x <= pit + 4 ? [pit, pit + 4] : [-end, end]; w.x = Math.min(high, Math.max(low, w.x + (down.has(':right') - down.has(':left')) * n / 10)) },
    pointer: () => {}, draw: () => {},
    back: (x) => { w.x = x; down.clear() },
    snapshot: () => ({ state: { x: w.x } }),
  }
}
const from = (...at) => at.map((x) => ({ text: `at ${x}`, device: 'desktop', bytes: x }))
const look = (g, moments) => outside({ g, game: 'kite', moments, rules: [], rand: luck(1), hands: [':left', ':right'], span: 1000, limit: 1e6 })

const caught = look(line(400, 1000), from(-300, 0, 402, 500, 700))
assert.match(caught.what, /^caught at 402/)
assert.equal(caught.text, 'at 402')
assert.equal(look(line(4000, 1000), from(-300, 0, 402, 500)).what, undefined)
assert.equal(look(line(4000, 2), from(-1, 0, 1)).what, undefined)
// A trap in a later walk from the pit is a trap, not a caught player.
const traps = line(400, 1000), step = traps.step
let left = 3600 * 3.5 * 5
traps.step = (n) => { left -= n; if (left < 0 && traps.snapshot().state.x >= 400) throw Error('trap'); step(n) }
assert.equal(look(traps, from(-300, 0, 402, 500, 700)).fault.what, 'trap')
// A mark stops at its own tick, and each walk is 60 s.
const seen = [], ticks = []
play(line(4000, 1000), '7 :right\n8 :right', 'desktop', 'kite', [], (t) => ticks.push(t), [7], (t) => seen.push(t))
assert.deepEqual([seen, ticks], [[7], [5, 10, 15]])
console.log('hunt: a pit is found, a field and a small room are not')
