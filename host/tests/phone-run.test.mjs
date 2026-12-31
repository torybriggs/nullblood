import assert from 'node:assert/strict'
import { test } from 'node:test'

const storage = () => { const all = new Map(); return { getItem: (k) => all.get(k) ?? null, setItem: (k, v) => all.set(k, `${v}`), removeItem: (k) => all.delete(k) } }

test('a new page goes on with the run of its tab, also after a step of minutes', async (t) => {
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()
  let now = 1e12
  t.mock.method(Date, 'now', () => now)
  const { drop, goesOn, save, take, unfinished } = await import('../../site/bench/run.js')
  const run = { id: 'a', next: 1 }
  assert.equal(unfinished(), undefined)
  take(run)

  // A step with a limit of 150 s takes 73 s, and then its page ends.
  save(run, 150)
  now += 73_000
  assert.equal(goesOn(unfinished(), 'navigate'), true) // The browser stopped the page in the step.
  save({ ...run, next: 2 })
  now += 1000
  assert.equal(unfinished().next, 2)
  assert.equal(goesOn(unfinished(), 'navigate'), true)

  // A person who comes back later gets the choice, and a reload goes on.
  now += 5 * 60_000
  assert.equal(goesOn(unfinished(), 'navigate'), false)
  assert.equal(goesOn(unfinished(), 'reload'), true)
  sessionStorage.removeItem('nullblood-bench')
  save(run)
  assert.equal(goesOn(unfinished(), 'navigate'), false) // Another tab.
  now += 20 * 60_000
  assert.equal(unfinished(), undefined)

  save({ ...run, done: true })
  assert.equal(unfinished(), undefined)
  save(run)
  drop()
  assert.equal(unfinished(), undefined)
})
