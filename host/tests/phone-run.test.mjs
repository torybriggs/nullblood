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

test('a record names the work in a slow frame, also that of a worker', async () => {
  const { watchWork } = await import('../../site/bench/watch.js')
  let now = 0, worker
  const win = {
    performance: { now: () => now }, fetch: async () => { now += 3 }, createImageBitmap: async () => {},
    Worker: class { constructor() { worker = this } addEventListener(type, f) { this.answer = f } postMessage() {} },
    GPUQueue: class { copyExternalImageToTexture() { now += 2 } writeBuffer() { now += 1 } },
  }
  const work = watchWork(win), queue = new win.GPUQueue()
  win.fetch('/labplaces/assets/a.webp?1')
  new win.Worker('cutter.js').postMessage({ file: {} })
  queue.writeBuffer(null, 0, new Uint8Array(100))
  queue.writeBuffer(null, 0, new Uint8Array(200 * 1024))
  now = 20
  worker.answer()
  queue.copyExternalImageToTexture({}, {}, [1024, 256])
  assert.deepEqual(work.during(0, 10), ['fetch a.webp?1 3', 'write 200 KB 1', 'decode in the worker 17'])
  assert.deepEqual(work.during(20, 30), ['upload 1024x256 2'])
})
