// The debug menu in the real page, in play: a finger, a mouse, the keys and a gamepad in Chrome, and the keys and a finger in WebKit. Use the Kite build.
// It checks that a slider moves its value and that a reload keeps it. `--shot DIR` keeps pictures. The engine tests check that a changed game saves nothing.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { openGame } from '../lib/browser.mjs'
import { mac } from '../lib/os.mjs'
import { servePages } from '../lib/pages.mjs'
import { withSafari } from '../lib/safari.mjs'
import { root } from '../lib/files.mjs'
import { advance, nodeGame, underGPU } from './run.mjs'

await underGPU([], true)
const shots = process.argv.includes('--shot') ? process.argv[process.argv.indexOf('--shot') + 1] : ''
// Places on a page of 382 by 580 points (`Board` in engine/debug/board.blood, `Page` in engine/ui/page.blood).
const CORNER = [24, 24], DEBUG_ROW = [191, 424], CLOSE = [352, 310]
const row = (i) => 374 + (i + 0.5) * 44, tab = (i) => [38 + i * 61, 350], level = (i) => [14 + 354 * (i + 0.5) / 4, row(0)], slider = (part) => 205 + 163 * part
const BLOOM = 2, RELOAD = 3 // The rows of a 2D game: the levels, exposure, bloom, and then what waits for a reload.

const pad = `{ const p = { connected: true, index: 0, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
  navigator.getGamepads = () => window.padOn ? [p] : []
  window.press = async (i) => { window.padOn = true; p.buttons[i] = { pressed: true, value: 1 }; await new Promise((r) => setTimeout(r, 90)); p.buttons[i] = { pressed: false, value: 0 }; await new Promise((r) => setTimeout(r, 90)) } }`
const { page, browser, errors } = await openGame('kite', { device: 'phone', query: 'telemetry=0&debug', init: pad })
const menu = () => page.evaluate(() => nullblood.state().debug)
const kept = (name = 'nullblood/kite.debug') => page.evaluate((name) => localStorage[name] ?? '', name)
const until = (test, arg) => page.waitForFunction(test, arg, { timeout: 5000 })
const opened = (open) => until((open) => (nullblood.state().debug?.open ?? false) === open, open)
const cdp = await page.context().newCDPSession(page)
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
const frames = (n = 4) => page.evaluate(async (n) => { for (; n; n--) await new Promise(requestAnimationFrame) }, n)
const tap = async ([x, y]) => { await touch('touchStart', x, y); await frames(); await touch('touchEnd'); await frames() }
const playing = () => page.waitForFunction(() => window.nullblood && document.body.dataset.state === 'play')
try {
  // A finger: the pause, the row "Debug", and a slider.
  await tap(CORNER)
  await tap(DEBUG_ROW)
  await opened(true)
  await touch('touchStart', slider(0.25), row(BLOOM))
  await frames()
  for (let i = 1; i <= 10; i++) { await touch('touchMove', slider(0.25 + 0.05 * i), row(BLOOM)); await frames(1) }
  await frames()
  if (shots) await page.screenshot({ path: join(shots, 'held.png') })
  await touch('touchEnd')
  await until(() => localStorage['nullblood/kite.debug']?.includes('bloom=3'))
  // A level waits for the reload, and the menu is open again after it.
  await tap(level(3))
  await until(() => localStorage['nullblood/kite.debug']?.includes('level=3'))
  if (shots) await page.screenshot({ path: join(shots, 'waits.png') })
  await touch('touchStart', 191, row(RELOAD))
  await frames()
  await Promise.all([page.waitForNavigation(), touch('touchEnd')])
  await playing()
  await opened(true)
  assert.match(await kept(), /level=3/)
  assert.ok(!(await kept()).includes('@'))
  assert.match(await page.evaluate(() => nullblood.perf().debug), /level=3/)
  await tap(CLOSE)
  await opened(false)

  // The keys and the mouse.
  for (const key of ['F1', 'Backquote']) {
    await page.keyboard.press(key, { delay: 60 })
    await opened(true)
    await page.keyboard.press(key, { delay: 60 })
    await opened(false)
  }
  await page.keyboard.press('F1', { delay: 60 })
  await opened(true)
  await page.mouse.click(...tab(1), { delay: 60 })
  await until(() => nullblood.state().debug.tab === 'Speed')
  await page.waitForTimeout(700)
  if (shots) await page.screenshot({ path: join(shots, 'speed.png') })
  await page.keyboard.press('F1', { delay: 60 })
  await opened(false)

  // A gamepad: Start or Back opens the pause, the cross goes to "Debug", and the shoulder goes to the next page.
  await frames() // The menu keeps the tick in which its key goes up.
  await page.evaluate(() => press(8))
  await until(() => nullblood.state().menu)
  for (let i = 0; i < 8 && !(await menu())?.open; i++) {
    await page.evaluate(() => press(13))
    if (await page.evaluate(() => nullblood.state().menu?.row) === 2) await page.evaluate(() => press(0))
  }
  await opened(true)
  await page.evaluate(() => press(5))
  await until(() => nullblood.state().debug.tab === 'View')
  await page.evaluate(() => press(1))
  await opened(false)
  await page.evaluate(() => { window.padOn = false })

  // A recording with the menu in it gives the same run in Node: Space on a row is for the menu, and Space after it is for the game.
  await page.goto('http://localhost/kite/index.html?telemetry=0&record&debug')
  await playing()
  for (const key of ['F1', 'ArrowDown', 'Space', 'F1', 'Space', 'F1', 'F1', 'Space']) { await page.keyboard.press(key, { delay: 60 }); await page.waitForTimeout(100) }
  const log = await page.evaluate(() => nullblood.log())
  assert.ok(log.final.state.started && log.debug)
  const again = await nodeGame({ ...log, screen: log.events.findLast((e) => e[1] === 'screen')?.[2] ?? log.start?.screen, device: 'phone' })
  assert.deepEqual(advance({ start: 0, stop: log.ticks, events: log.events }, { ...again, draw: undefined }).snapshot.state, log.final.state)

  // `?debug=0` turns it off for this device.
  await page.goto('http://localhost/kite/index.html?telemetry=0&debug=0')
  await playing()
  await page.keyboard.press('F1', { delay: 60 })
  await frames(20)
  assert.equal(await menu(), undefined)
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(await page.evaluate(() => JSON.stringify([nullblood.state(), nullblood.log().events.slice(-12)])).catch(() => ''))
  throw e
} finally { await browser.close() }

if (!mac) { console.log('The debug menu works in Chrome with a finger, a mouse, the keys and a gamepad. SKIPPED: the test in WebKit works only on a Mac.'); process.exit() }
const { base, close } = await servePages((path) => join(root, 'dist', path))
try {
  await withSafari(async ({ open, run, size, shot }) => {
    await size(382, 580)
    await open(`${base}/kite/index.html?telemetry=0&debug`)
    const wait = (test) => run(`for (let i = 0; i < 200; i++) { try { if (${test}) return } catch {} await new Promise((r) => setTimeout(r, 25)) } throw Error(${JSON.stringify(`never: ${test}`)})`)
    const send = (target, type, init) => run(`(${target}).dispatchEvent(new ${init.pointerId ? 'PointerEvent' : 'KeyboardEvent'}('${type}', { bubbles: true, cancelable: true, ...${JSON.stringify(init)} })); await new Promise((r) => setTimeout(r, 60))`)
    const finger = (type, x, y) => send(`document.querySelector('canvas')`, type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 })
    await wait(`window.nullblood && document.body.dataset.state === 'play'`)
    await run(`HTMLCanvasElement.prototype.setPointerCapture = () => {}`) // WebKit refuses it for a finger that a script makes.
    await send('window', 'keydown', { code: 'F1', key: 'F1' })
    await send('window', 'keyup', { code: 'F1', key: 'F1' })
    await wait(`nullblood.state().debug.open`)
    await finger('pointerdown', slider(0.25), row(BLOOM))
    for (let i = 1; i <= 5; i++) await finger('pointermove', slider(0.25 + 0.1 * i), row(BLOOM))
    await finger('pointerup', slider(0.75), row(BLOOM))
    await wait(`localStorage['nullblood/kite.debug'].includes('bloom=3')`)
    if (shots) await shot(join(shots, 'webkit.png'))
    await run(`localStorage.clear()`)
  })
} finally { close() }
console.log('The debug menu works in Chrome with a finger, a mouse, the keys and a gamepad, and in WebKit with the keys and a finger.')
