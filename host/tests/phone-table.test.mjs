import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newest, visit } from '../../tools/harness/phone-table.mjs'

const late = (at, ms = 34, next = 1) => ({ at, ms, next })
const row = (frames, more = {}) => ({
  source: 'device', session: 'a', time: `2026-12-29T01:00:${String(frames / 600).padStart(2, '0')}Z`, playMinutes: frames / 3600, frames, cpuMs: { p50: 1, p99: 2, n: 600 },
  env: { game: 'slumberfell', width: 1902, height: 1074 }, gpuMs: { scene: 1 }, late: [], ...more,
})

test('a late frame in two rows counts one time, and its later row knows the frame after it', () => {
  const v = visit([row(600, { late: [late(5), late(9, 34, 0)] }), row(1200, { late: [late(5), late(9, 34, 33), late(12)] })])
  assert.deepEqual([v.late, v.own, v.atLeast], [3, 1, false])
})

test('a full list with no frame of the row before it has lost frames', () => {
  const many = (from) => Array.from({ length: 40 }, (_, i) => late(from + i + 1))
  assert.equal(visit([row(600, { late: many(0) }), row(1200, { late: many(20) })]).late, 60)
  assert.equal(visit([row(600, { late: many(0) }), row(1200, { late: many(20) })]).atLeast, true) // The first row: nobody knows what was before its list.
  assert.equal(visit([row(600, { late: many(0).slice(5) }), row(1200, { late: many(5) })]).atLeast, false)
  assert.equal(visit([row(600, { late: many(0).slice(5) }), row(1200, { late: many(50) })]).atLeast, true)
})

test('the first picture is without the hidden time, and the processor has the worst 10 s', () => {
  const v = visit([row(600, { cpuMs: { p50: 3, p99: 9, n: 600 } }), row(1200, { loadMs: { open: 500, pipelines: 2500, frame: 4000, hidden: 1000 } })])
  assert.deepEqual([v.first, v.wait, v.cpu[1]], [3000, 2000, 9])
})

test('the newest visit counts, not a short one', () => {
  const old = row(3600), last = row(7200, { session: 'b', time: '2026-12-29T02:00:00Z' }), short = row(60, { session: 'c', time: '2026-12-29T03:00:00Z' })
  const [v, ...rest] = newest([old, last, short])
  assert.deepEqual([v.session, v.visits, v.total, rest.length], ['b', 2, 3, 0])
})
