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
console.log('the page opens, and a dead page ends')
