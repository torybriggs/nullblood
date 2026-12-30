import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pack, records, unpack } from '../visit.js'
import { gather, keepBuild } from '../../tools/lib/visits.mjs'

const finger = (tick, id, x, down = true, width = 951) => [tick, id, x, 0.5, width, 537, down]
const events = [[0, ':lost', true], finger(3, 1, 0.1), finger(4, 1, 0.12345), finger(4, 2, 0.9), finger(5, 1, 0.2), [5, 'KeyW', true], finger(6, 1, 0.3, true, 537), finger(7, 1, 0.3, true, 537), finger(9, 1, 0.3, false, 537), finger(9, 2, 0.8), [9, 'screen', [1, 2, 3, 0, 0, 0, 0]],
  [...finger(10, 1, 0.4), true], [...finger(11, 1, 0.5), true], finger(12, 1, 0.5)] // The mouse, and then a finger with the same number.

test('a packed log gives the same events, and a move is short', () => {
  assert.deepEqual(unpack(pack(events)), events)
  assert.deepEqual(pack(events)[2], [4, 1, 0.12345, 0.5])
  assert.deepEqual(pack(events).slice(-3).map((e) => e.length), [8, 4, 7])
})

test('each part of a long visit can be read alone, and a part that comes two times counts one time', () => {
  const long = Array.from({ length: 4000 }, (_, i) => finger(i, 1, (i % 1000) / 1000))
  const parts = JSON.parse(JSON.stringify([...records({ seed: 7, events: long }, 0, { game: 'slumberfell', build: 'b', start: { saved: 'x' } })]))
  assert.deepEqual(parts.map((p) => p.start?.saved), ['x', undefined, undefined, undefined])
  assert.deepEqual(parts.map((p) => [p.from, p.to, p.seed]), [[0, 1000, 7], [1000, 2000, 7], [2000, 3000, 7], [3000, 4000, 7]])
  for (const p of parts) assert.ok(JSON.stringify(p).length < 60_000)
  const row = { source: 'device', session: 's', inputs: 4000 }
  const again = JSON.parse(JSON.stringify([...records({ seed: 7, events: long }, 1200, {})]))[0]
  const all = gather([parts[1], again, { ...row, ticks: 9 }, parts[0], parts[3], parts[2], parts[1], { ...row, ticks: 5 }])
  assert.deepEqual(all.events, long)
  assert.deepEqual(all.rows.map((r) => r.ticks), [5, 9])
  const lost = gather([parts[0], parts[2], row])
  assert.equal(lost.events.length, 1000)
  assert.equal(lost.sent, 4000)
})

test('only the last ten builds stay', () => {
  const home = mkdtempSync(join(tmpdir(), 'visit-'))
  try {
    const dist = join(home, 'dist'), builds = join(home, 'builds'), names = []
    mkdirSync(join(dist, 'slumberfell'), { recursive: true })
    for (let i = 0; i < 12; i++) {
      writeFileSync(join(dist, 'slumberfell/game.wasm'), `build ${i}`)
      const build = createHash('sha256').update(`build ${i}`).digest('hex')
      names.push(`${build}.wasm`)
      keepBuild('slumberfell', build, builds, dist)
      if (i < 10) utimesSync(join(builds, names[i]), 1000 + i, 1000 + i)
      if (i === 10) keepBuild('slumberfell', names[1].slice(0, 64), builds, dist) // Played again, so it is new.
    }
    keepBuild('slumberfell', 'f'.repeat(64), builds, dist) // Not in `dist` any more.
    assert.deepEqual(readdirSync(builds).sort(), [names[1], ...names.slice(3)].sort())
  } finally { rmSync(home, { recursive: true }) }
})
