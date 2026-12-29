import assert from 'node:assert/strict'
import { test } from 'node:test'

globalThis.addEventListener ??= () => {}
const { createClock, reportSession } = await import('../telemetry.js')
const { createTimer, summarize } = await import('../timer.js')

/** Runs a clock with these intervals in ms. */
function clockOf(intervals) {
  const clock = createClock()
  let now = 1000
  clock.run(now, () => {})
  for (const ms of intervals) clock.run(now += ms, () => {})
  return clock.summary()
}
const steady = (n) => Array(n).fill(16.67)

test('a late callback with an early one after it is not a lost frame', () => {
  const s = clockOf([...steady(50), 34.2, 0.6, ...steady(46), 30.5, 3.1])
  assert.equal(s.missedFrames, 0)
  assert.equal(s.latePairs, 0.02)
  assert.equal(s.late.length, 2)
})

test('a missing callback is a lost frame, also as the latest one', () => {
  const s = clockOf([...steady(50), 33.3, ...steady(48), 33.3])
  assert.equal(s.missedFrames, 0.02)
  assert.equal(s.latePairs, 0)
})

test('the count stays correct when the window starts again', () => {
  const s = clockOf([...steady(599), 34.2, 0.6, ...steady(20)])
  assert.equal(s.missedFrames, 0)
  assert.equal(s.latePairs, 1 / 600)
})

test('a clock with no interval gives zero', () => {
  const s = createClock().summary()
  assert.deepEqual([s.missedFrames, s.latePairs], [0, 0])
})

test('each mark counts one time in a frame, and a late frame names it', () => {
  const clock = createClock()
  let now = 1000
  const frame = (ms, ...names) => { names.forEach(clock.mark); clock.run(now += ms, () => {}) }
  frame(0, 'tap down') // The first frame has no interval.
  frame(16.67, 'tap down')
  frame(34, 'tap down', 'sound', 'sound')
  frame(12, 'tap up')
  const { marked, late, lateTaps } = clock.summary()
  assert.equal(lateTaps, 1)
  assert.deepEqual(marked, { 'tap down': { frames: 2, late: 1 }, sound: { frames: 1, late: 1 }, 'tap up': { frames: 1, late: 0 } })
  assert.deepEqual(late[0].marks, ['tap down', 'sound', 'sound'])
})

test('the changes of the size of the picture have a number', () => {
  const clock = createClock()
  for (const scale of [1, 1, 0.85, 0.85, 1, 1]) clock.size(scale)
  assert.equal(clock.summary().sizes, 2)
})

test('a tap on a display with 30 pictures in a second is no late tap', () => {
  const clock = createClock()
  for (let i = 0; i < 9; i++) { if (i === 4) clock.mark('tap down'); clock.run(1000 + i * 33.34, () => {}) }
  assert.equal(clock.summary().lateTaps, 0)
})

test('inputs that the server did not confirm go again, and the last ones go with a beacon', async (t) => {
  const page = Object.assign(new EventTarget(), { hidden: false }), sent = [], beacons = []
  let up = false, tick, bad
  t.mock.method(globalThis, 'setInterval', (f) => { tick = f })
  t.mock.method(globalThis, 'fetch', async (_, { body }) => { sent.push(JSON.parse(body)); if (!up) throw Error('no net'); return { ok: JSON.parse(body).from !== bad } })
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: (_, body) => beacons.push(JSON.parse(body)) > 0 })
  globalThis.document = page
  const events = [1, 2]
  function* inputs(known) { for (let from = known; from < events.length; from += 2) yield { source: 'inputs', from, to: Math.min(from + 2, events.length) } }
  reportSession('/telemetry', () => ({ frames: 1 }), true, () => {}, inputs)
  const parts = async () => { tick(); await new Promise((r) => setImmediate(r)); return sent.splice(0).filter((r) => r.source === 'inputs').map((r) => [r.from, r.to]) }
  assert.deepEqual(await parts(), [[0, 2]])
  events.push(3)
  up = true
  bad = 0 // The second part arrives and the first one does not.
  assert.deepEqual(await parts(), [[0, 2], [2, 3]])
  bad = undefined
  assert.deepEqual(await parts(), [[0, 2], [2, 3]])
  assert.deepEqual(await parts(), [])
  events.push(4)
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(beacons.map((r) => [r.source, r.from]), [['inputs', 3], ['device', undefined]])
  assert.equal(new Set(beacons.map((r) => r.session)).size, 1)
})

test('the time in which no pass runs is `wait`, and not the time of the next pass', () => {
  // `skin` starts 4 ms after `sky` ends. `scene` starts during `skin`. The second `skin` ends before `scene` does.
  const { gpuMs, gpuRawMs } = summarize(['sky', 'skin', 'scene', 'skin', 'present'], [0, 1, 5, 5.5, 5.25, 9, 6, 7, 9.5, 10])
  assert.deepEqual(gpuMs, { total: 10, wait: 4.5, sky: 1, skin: 0.5, scene: 3.5, present: 0.5 })
  assert.deepEqual(gpuRawMs, { sky: 1, skin: 1.5, scene: 3.75, present: 0.5 })
  const { total, ...parts } = gpuMs
  assert.equal(Object.values(parts).reduce((a, b) => a + b), total)
  // The last pass starts first, so there is no time without a pass.
  assert.deepEqual(summarize(['sky', 'scene', 'skin'], [0, 1, 5, 7, 1, 6]).gpuMs, { total: 7, wait: 0, sky: 1, skin: 5, scene: 1 })
})

test('the mean time of a pass counts the frames without it, and starts again after each read', async () => {
  globalThis.GPUBufferUsage = {}
  globalThis.GPUMapMode = {}
  let ns
  const buffer = () => ({ mapAsync: async () => {}, getMappedRange: () => BigUint64Array.from(ns).buffer, unmap() {} })
  const timer = createTimer({ features: new Set(['timestamp-query']), createQuerySet: () => ({}), createBuffer: buffer }, true, () => {})
  const frame = async (labels, times) => { ns = times; labels.forEach(timer.next); timer.read(); await new Promise((r) => setImmediate(r)) }
  await frame(['sky', 'scene'], [0n, 2_000_000n, 2_000_000n, 6_000_000n])
  await frame(['scene'], [16_000_000n, 18_000_000n])
  assert.deepEqual(timer.mean(), { n: 2, ms: { total: 4, wait: 0, sky: 1, scene: 3 } })
  assert.deepEqual(timer.mean(), { n: 0, ms: {} })
  assert.equal(timer.times().gpuMs.scene, 2)
  // `maps` has no work in the second frame, so its times are those of the first one, 700 ms before.
  await frame(['maps', 'skin'], [20_000_000n, 21_000_000n, 21_000_000n, 22_000_000n])
  await frame(['maps', 'skin'], [20_000_000n, 21_000_000n, 720_000_000n, 723_000_000n])
  assert.deepEqual(timer.times(), { gpuMs: { total: 3, wait: 0, skin: 3 }, gpuRawMs: { skin: 3 } })
  assert.deepEqual(timer.mean(), { n: 2, ms: { total: 2.5, wait: 0, maps: 0.5, skin: 2 } })
})
