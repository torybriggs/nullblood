// What `tools/budget` says about a measurement.
import test from 'node:test'
import assert from 'node:assert/strict'
import { again, judge } from '../../tools/lib/budget.mjs'

const saved = { title: 2.8, lake: 2.6 }
const run = (title, lake = [2.6, 2.6]) => ({ title: { now: title[0], reference: title[1] }, lake: { now: lake[0], reference: lake[1] } })
const says = (...runs) => judge(runs, saved)

test('a slow Mac gives no pass and no failure', () => {
  assert.deepEqual(says(run([3.46, 3.5])), { slow: ['title'], above: [] })
  assert.deepEqual(says(run([2.8, 2.8]), run([2.8, 2.8], [2.6, 2.9])), { slow: ['lake'], above: [] })
})

test('a view fails when it is above the limit in two runs', () => {
  const over = run([3.21, 3])
  assert.equal(again(over), true)
  assert.equal(again(run([3.2, 2.8])), false)
  assert.deepEqual(says(over, over), { slow: [], above: ['title'] })
  assert.deepEqual(says(over, run([3.19, 3])), { slow: [], above: [] })
  assert.deepEqual(says(run([3.1, 2.8])), { slow: [], above: [] })
})
