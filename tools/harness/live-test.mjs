// `?live`: a new build loads the page again, and the run is at the same tick with the same state. Use the Kite build.
// It works in a small copy of the checkout with a false `tools/build`: a change of the source changes only the bytes of the build.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openGame } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { advance, nodeGame, underGPU } from './run.mjs'

await underGPU([], true)
const copy = realpathSync(mkdtempSync(join(tmpdir(), 'nullblood-live-'))), world = join(copy, 'games/kite/world.blood')
for (const folder of ['tools', 'host', 'games/kite', 'dist/kite']) cpSync(join(root, folder), join(copy, folder), { recursive: true })
mkdirSync(join(copy, 'engine'))
symlinkSync(join(root, 'node_modules'), join(copy, 'node_modules'))
writeFileSync(join(copy, '.git'), '')
// An empty custom section (0, its length, the length of its name) is a correct part of a build.
writeFileSync(join(copy, 'tools/build'), `#!/bin/sh
if grep -q FAULT games/kite/world.blood; then echo 'error: this is a fault'; exit 1; fi
cp '${join(root, 'dist/kite/game.wasm')}' .new
grep -c '// change' games/kite/world.blood | while read -r n; do while [ "$n" -gt 0 ]; do printf '\\0\\2\\1x' >> .new; n=$((n - 1)); done; done
mv .new dist/kite/game.wasm
`)
const server = spawn(process.execPath, ['tools/serve', '0', '--live'], { cwd: copy, env: { ...process.env, REPORTS: join(copy, 'reports') }, stdio: ['ignore', 'pipe', 'inherit'] })
let browser
try {
  const origin = (await new Promise((done) => server.stdout.once('data', done))).toString().trim().replace(/\/$/, '')
  const opened = await openGame('kite', { device: 'phone', query: 'telemetry=0&live', origin })
  browser = opened.browser
  const { page } = opened
  /** Changes the source, waits for the new page, and gives the last tick of the old one. */
  const change = async (text) => {
    await page.evaluate(() => { window.OLD = true })
    appendFileSync(world, text)
    const loaded = page.waitForEvent('load')
    const last = page.evaluate(() => new Promise((done) => addEventListener('pagehide', () => done()))).catch(() => {})
    const tick = await page.evaluate(() => nullblood.snapshot().tick)
    await loaded; await last
    await page.waitForFunction(() => window.nullblood && document.body.dataset.state === 'play')
    return tick
  }
  for (let i = 0; i < 5; i++) { await page.keyboard.down('Space'); await page.waitForTimeout(80); await page.keyboard.up('Space'); await page.waitForTimeout(120) }
  await page.keyboard.down('Space') // It stays down during the change.
  const pressed = await page.evaluate(() => nullblood.log().events.length)
  const before = await change('// change\n')
  const log = await page.evaluate(() => nullblood.log())
  assert.ok(pressed >= 10 && log.events.filter((e) => e[1] === 'Space').length === pressed + 1, `${pressed} events, then ${log.events.length}`)
  assert.ok(log.ticks >= before, `tick ${log.ticks} after ${before}`)
  assert.deepEqual(advance({ start: 0, stop: log.ticks, events: log.events }, { ...await nodeGame({ ...log, screen: log.events.findLast((e) => e[1] === 'screen')[2] }), draw: undefined }).snapshot.state, log.final.state)
  assert.deepEqual(await page.evaluate(() => nullblood.snapshot().input.down), [])
  assert.equal((await fetch(`${origin}/live?game=nothing`)).status, 404)
  assert.equal((await fetch(`${origin}/live?game=kite`, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  // A fault is a text, and the game goes on.
  appendFileSync(world, 'FAULT\n')
  await page.waitForFunction(() => /this is a fault/.test(document.querySelector('output').textContent))
  const tick = await page.evaluate(() => nullblood.snapshot().tick)
  await page.waitForFunction((tick) => nullblood.snapshot().tick > tick, tick)
  console.log(`a new build at tick ${before} goes on from the same run, and a fault is a text`)
} finally {
  await browser?.close()
  server.kill()
  rmSync(copy, { recursive: true })
}
