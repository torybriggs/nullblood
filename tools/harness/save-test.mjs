// A save in the real page, in play: a best score comes back, and no text can stop a start. Use the Kite build.
import assert from 'node:assert/strict'
import { openGame } from '../lib/browser.mjs'
import { plan } from './replay.mjs'
import { underGPU } from './run.mjs'

await underGPU([], true)
// A text with `trap=1` stops the game, as a fault in the code of a game would. `lost=1` is a fault outside of it, such as a lost GPU.
const init = `{ const open = WebAssembly.instantiate
  WebAssembly.instantiate = async (...a) => {
    const made = await open(...a), real = (made.instance ?? made).exports
    const text = (at, n) => new TextDecoder().decode(new Uint8Array(real.memory.buffer, at, n))
    const exports = { ...real, nullblood_recall: real.nullblood_recall && ((g, at, n) => { const saved = text(at, n); if (saved.includes('trap=1')) throw new WebAssembly.RuntimeError('unreachable'); if (saved.includes('lost=1')) throw Error('the GPU is lost'); real.nullblood_recall(g, at, n) }) }
    return made.instance ? { module: made.module, instance: { exports } } : { exports }
  } }`
const { page, browser, errors } = await openGame('kite', { device: 'phone', query: 'telemetry=0', init })
const best = () => page.evaluate(() => nullblood.state().best)
const text = () => page.evaluate(() => localStorage['nullblood/kite'] ?? '')
const again = async (saved) => {
  // The page writes its save when it goes away, so the new text goes in before the next one starts.
  if (saved !== undefined) await page.evaluate((saved) => { addEventListener('pagehide', () => { localStorage['nullblood/kite'] = saved }) }, saved)
  await page.reload()
  await page.waitForFunction(() => window.nullblood && document.body.dataset.state === 'play')
}
try {
  assert.equal(await best(), 0)
  const { events, info } = plan('kite', { script: 'games/kite/plays/long.play', device: 'phone' })
  await page.evaluate(({ events, ticks }) => {
    let at = 0
    for (const [tick, ...event] of events) { nullblood.step(tick - at); at = tick; nullblood.step(0, [event]) }
    nullblood.step(ticks - at)
  }, { events, ticks: info.ticks })
  const score = await best()
  assert.ok(score > 0)
  await page.waitForFunction((line) => localStorage['nullblood/kite']?.includes(line), `best=${score}\n`, { timeout: 3000 })
  await again()
  assert.equal(await best(), score)

  await again('best=77\nsettings.music=2\nfrom.a.later.version=5\n')
  assert.equal(await best(), 77)
  for (const bad of ['{', 'best=', 'best=\n', '\0\n=\n', 'best=-4\n', 'best=7', `best=${'9'.repeat(500)}\n`, 'null', 'settings.quality=99\n']) {
    await again(bad)
    assert.equal(await best(), 0, `${bad.slice(0, 30)} gives a best score of ${await best()}`)
  }
  // Another page saves a better score while this one waits for its shaders. This one must not keep the older score.
  await again('best=77\n')
  await page.context().route('http://localhost/other', (route) => route.fulfill({ body: 'another page', contentType: 'text/html' }))
  const [other] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { open('/other') })])
  await other.waitForLoadState()
  await page.addInitScript(() => {
    if (sessionStorage.slow !== '1') return
    sessionStorage.slow = ''
    const real = GPUDevice.prototype.createRenderPipelineAsync, wait = new Promise((go) => { window.go = go })
    GPUDevice.prototype.createRenderPipelineAsync = async function (...a) { window.waits = true; await wait; return real.apply(this, a) }
  })
  await page.evaluate(() => { sessionStorage.slow = '1' })
  await page.reload()
  await page.waitForFunction(() => window.waits)
  await page.waitForTimeout(500) // The start has read the save.
  await other.evaluate(() => { localStorage['nullblood/kite'] = 'best=99\n' })
  await page.waitForTimeout(200)
  await page.evaluate(() => go())
  await page.waitForFunction(() => window.nullblood && document.body.dataset.state === 'play' && nullblood.state().best === 99, null, { timeout: 15_000 })
    .catch(() => assert.fail('a page that loads misses the save of another page'))
  assert.ok((await text()).includes('best=99\n'))
  await other.close()
  assert.deepEqual(errors, [])

  await again('best=9\ntrap=1\n')
  await page.waitForFunction(() => window.nullblood && document.body.dataset.state === 'play' && nullblood.state().best === 0)
  assert.equal(await best(), 0)
  assert.equal(await page.evaluate(() => localStorage['nullblood/kite.refused']), 'best=9\ntrap=1\n')
  assert.equal(errors.length, 1)

  await page.evaluate(() => addEventListener('pagehide', () => { localStorage['nullblood/kite'] = 'best=9\nlost=1\n' }))
  await page.reload()
  await page.waitForFunction(() => document.body.innerText.includes('the GPU is lost'))
  assert.equal(await page.evaluate(() => localStorage['nullblood/kite']), 'best=9\nlost=1\n')
  console.log(`best ${score} came back, 9 damaged texts and 1 trap start the game, and a lost GPU costs no save`)
} finally { await browser.close() }
