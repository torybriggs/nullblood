// The flag button, from the tap to the exact replay: a page on our server, a run, a note, and `tools/reports`. Use the Kite build.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openGame } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { underGPU } from './run.mjs'

await underGPU([], true)
const REPORTS = mkdtempSync(join(tmpdir(), 'nullblood-reports-')), env = { ...process.env, REPORTS }
const server = spawn(process.execPath, ['tools/serve', '0'], { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] })
const reports = (...a) => execFileSync(join(root, 'tools/reports'), a, { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
let browser
// With `BOOM`, the next call gives the same memory back two times: a true trap, and each later call traps too.
const init = `try { localStorage['nullblood/kite'] ??= 'best=5\\n' } catch {}
  const open = WebAssembly.instantiate
  WebAssembly.instantiate = async (...a) => {
    const { exports: real } = (await open(...a)).instance
    const exports = Object.fromEntries(Object.entries(real).map(([name, value]) => [name, typeof value === 'function' && name.startsWith('nullblood_')
      ? (...b) => { if (window.BOOM) { window.BOOM = false; const at = real.blood_alloc(32, 16); real.blood_free(at, 32); real.blood_free(at, 32) } return value(...b) } : value]))
    return { instance: { exports } }
  }`
try {
  const origin = (await new Promise((done) => server.stdout.once('data', done))).toString().trim().replace(/\/$/, '')
  const game = await openGame('kite', { device: 'phone', query: 'telemetry=0', origin, init })
  browser = game.browser
  const { page, errors } = game
  // A player: some presses, and one turn of the phone.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down('Space'); await page.waitForTimeout(90); await page.keyboard.up('Space'); await page.waitForTimeout(110)
    if (i === 4) await page.setViewportSize({ width: 580, height: 382 })
  }
  await page.click('.flag')
  await page.waitForSelector('.report[open]')
  const tick = await page.evaluate(() => nullblood.snapshot().tick)
  await page.keyboard.type('The kite stops here. M')
  if (process.env.SHOT) { mkdirSync('.build', { recursive: true }); await page.setViewportSize({ width: 382, height: 580 }); await page.screenshot({ path: process.env.SHOT }) }
  assert.equal(await page.evaluate(() => nullblood.snapshot().tick), tick) // The game waits, and the letters do not reach it.
  assert.deepEqual(await page.evaluate(() => nullblood.snapshot().input.down), [])
  await page.click('.report [value=send]')
  await page.waitForFunction(() => !document.querySelector('.report').open)
  await page.waitForFunction((tick) => nullblood.snapshot().tick > tick, tick)
  assert.deepEqual(errors, [])

  assert.match(reports(), /tick \d+ .*The kite stops here\. M/)
  const shown = JSON.parse(reports('show'))
  assert.equal(shown.tick, tick)
  assert.match(shown.saved, /best=5/)
  const played = JSON.parse(reports('play', '--picture'))
  assert.equal(played.same, true)
  assert.equal(played.state.best, 5)
  assert.ok(readFileSync(played.picture).length > 1000)
  assert.equal(JSON.parse(reports('play', '--before', '30')).tick, tick - 30)
  // `dist` has another build than the page: the page sends its own code.
  const builds = join(REPORTS, 'builds'), [code] = readdirSync(builds)
  const real = readFileSync(join(builds, code))
  rmSync(join(builds, code))
  await page.route('**/report', (route) => route.fulfill({ json: {} }), { times: 1 })
  await page.click('.flag')
  await page.waitForSelector('.report[open]')
  await page.click('.report [value=send]')
  await page.waitForFunction(() => !document.querySelector('.report').open)
  assert.deepEqual(readFileSync(join(builds, code)), real)
  // The game stops with an error: the tap on the flag does not load the page again, and the report has the run before it.
  await page.evaluate(() => { window.BOOM = true })
  await page.click('.flag')
  await page.waitForSelector('.report[open]')
  await page.click('.report [value=send]')
  await page.waitForFunction(() => /is saved/.test(document.querySelector('.report p').textContent))
  const stopped = JSON.parse(reports('show'))
  assert.match(stopped.stopped, /^Blood trap/)
  assert.ok(stopped.tick > tick && stopped.errors.length === 1)
  console.log(`a run of ${tick} ticks with a turned phone and a save plays again to the same state`)
} finally {
  await browser?.close()
  server.kill()
  if (!process.env.SHOT) rmSync(REPORTS, { recursive: true }); else console.log(REPORTS)
}
