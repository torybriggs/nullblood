// A page opens with no frame limit, as in each measurement, and a dead page gives the GPU back at its limit. Use the Kite build.
import assert from 'node:assert/strict'
import { openGame, UNLIMITED } from '../lib/browser.mjs'
import { underGPU } from './run.mjs'

await underGPU([], true)
const { browser } = await openGame('kite', { flags: UNLIMITED })
await browser.close()
const start = performance.now()
await assert.rejects(openGame('kite', { flags: UNLIMITED, limit: 1000, init: 'GPU.prototype.requestAdapter = () => new Promise(() => {})' }), { late: true })
const ms = Math.round(performance.now() - start)
assert.ok(ms < 15000, `the dead page took ${ms} ms`)
// The first answer is nothing, as in Chrome on Linux directly after its start. A browser that never gives a GPU says so at once.
const answers = (n) => `{ const ask = GPU.prototype.requestAdapter; window.asked = 0; GPU.prototype.requestAdapter = function (...a) { return ++asked > ${n} ? ask.apply(this, a) : Promise.resolve(null) } }`
for (const [nothing, state, asked] of [[1, 'play', 2], [2, 'refused', 2]]) {
  const { browser, page } = await openGame('kite', { init: answers(nothing) })
  await page.waitForFunction((s) => document.body.dataset.state === s, state, { timeout: 5000 })
  assert.equal(await page.evaluate(() => window.asked), asked)
  await browser.close()
}
console.log('the page opens, also when the second answer is the GPU, and a dead page ends')
