#!/usr/bin/env node
// Checks the live drop in a page that scrolls, through `mount.js`, in Chrome and in WebKit. Build first: tools/build drop, tools/build live.
// games/drop/check.mjs                       the checks
// tools/gpu games/drop/check.mjs --measure chrome   the GPU time of a frame at two sizes of a wide page at 2x. Alone on the GPU, 45 s.
// tools/gpu games/drop/check.mjs --measure webkit   the same at the size of the phone and of the wide page, 25 s
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { args } from '../../tools/lib/args.mjs'
import { openChrome } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'
import { servePages } from '../../tools/lib/pages.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'
import { underGPU } from '../../tools/harness/run.mjs'

const { values: o } = args(import.meta.url, { options: { measure: { type: 'string' } } })
await underGPU([], !o.measure)
const server = await servePages((path) => join(root, path === '/index.html' ? 'games/drop/blank.html' : `dist${path}`))
const START = `
  document.body.style.cssText = 'margin:0;height:4000px;background:radial-gradient(#7A0F1E,#1E0509) fixed'
  const place = document.body.appendChild(document.createElement('div'))
  place.style.cssText = 'width:' + innerWidth + 'px;aspect-ratio:9/11'
  if (window.inside) { place.innerHTML = '<img src="/drop/assets/still.webp" style="display:block;width:100%;height:100%;' + inside + '">'; await place.firstChild.decode() }
  const { mount } = await import('/drop/assets/mount.js')
  window.drop = mount(place, { still: window.inside ? undefined : '/drop/assets/still.webp', ...(window.more ?? {}) })`
const run = (page, code) => page.evaluate(`(async () => { ${code}\n })()`)
/** The head of `games/live`, far below the first screen. */
const BELOW = `window.inside = 'opacity:1'; window.more = { program: '../../live/game.wasm', piece: 4, below: true, hover: true, form: 'inset(0)' }; document.body.innerHTML = '<div style="height:4000px"></div>';`
const LIVE = 'await drop.ready; await new Promise((done) => setTimeout(done, 300))'

const browser = await openChrome(['--enable-unsafe-webgpu', '--disable-dawn-features=timestamp_quantization'])
/** A page as a phone has it. `before` runs before the drop starts. */
async function open({ width = 410, height = 700, scale = 2, touch = true, reduced = false, before = '', slow = 0 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  const page = await context.newPage()
  page.faults = []
  page.on('pageerror', (e) => page.faults.push(e.message))
  page.on('console', (m) => { if (/^(error|warning)$/.test(m.type()) && !/404/.test(m.text())) page.faults.push(m.text()) })
  if (slow) await page.route('**/game.wasm', async (route) => { await pause(slow); await route.continue() })
  await page.goto(server.base)
  await run(page, before + START)
  return page
}
const facts = (page) => run(page, `return { canvas: !!document.querySelector('canvas'), still: getComputedStyle(document.querySelector('img') ?? document.head).visibility === 'visible' && !!document.querySelector('img'), tick: drop.live?.game.ticks(), draws: drop.live?.draws(), state: drop.live && JSON.parse(drop.live.game.state()) }`)

const checks = {
  async 'a fast start plays the opening'() {
    const page = await open()
    await run(page, 'await drop.ready')
    const at = await facts(page)
    assert(at.canvas && !at.still && at.tick < 60, JSON.stringify(at))
    await run(page, LIVE)
    assert((await facts(page)).tick > at.tick)
    return page
  },
  async 'a late start shows the still, and the live drop starts in the same pose'() {
    const page = await open({ slow: 1500 })
    await pause(1200)
    const before = await facts(page)
    assert(before.still && !before.canvas, JSON.stringify(before))
    const still = await page.screenshot({ clip: { x: 0, y: 0, width: 410, height: 501 } })
    await run(page, 'await drop.ready')
    const live = await page.screenshot({ clip: { x: 0, y: 0, width: 410, height: 501 } })
    const at = await facts(page)
    assert(at.canvas && !at.still && at.tick >= 109, JSON.stringify(at))
    const [mean, far] = await run(page, `
      const read = async (text) => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + text)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return c.getImageData(0, 0, b.width, b.height).data }
      const a = await read('${still.toString('base64')}'), b = await read('${live.toString('base64')}')
      let sum = 0, far = 0
      for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); sum += d; if (d > 60) far++ }
      return [sum / a.length, far / a.length]`)
    console.log(`  still to live: mean ${mean.toFixed(2)} of 255, ${(far * 100).toFixed(2)} % of the values differ by more than 60`)
    assert(mean < 2 && far < 0.01)
    return page
  },
  async 'the page has the still already: the live drop takes its place in the same pose'() {
    const page = await open({ before: `window.inside = 'opacity:1';` })
    assert((await facts(page)).still)
    await run(page, 'await drop.ready')
    const at = await facts(page)
    assert(!at.still && at.canvas && at.tick >= 109, JSON.stringify(at))
    await run(page, `document.querySelectorAll('img').length === 1 || (() => { throw Error('two stills') })(); dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))`)
    const left = await facts(page)
    assert(left.still && !left.canvas)
    return page
  },
  async 'the page shows its still late: a fast start plays the opening, and the still does not come over it'() {
    const page = await open({ before: `document.head.append(Object.assign(document.createElement('style'), { textContent: '@keyframes late { from { visibility: hidden } }' })); window.inside = 'animation:late 0.9s step-end';` })
    await run(page, 'await drop.ready')
    const at = await facts(page)
    assert(!at.still && at.canvas && at.tick < 60, JSON.stringify(at))
    await pause(1200)
    assert(!(await facts(page)).still)
    return page
  },
  async 'less motion: the still stays and no program runs'() {
    const page = await open({ reduced: true })
    await run(page, LIVE)
    const at = await facts(page)
    assert(at.still && !at.canvas)
    return page
  },
  async 'no WebGPU: the still stays'() {
    const page = await open({ before: `Object.defineProperty(navigator, 'gpu', { value: undefined });` })
    await run(page, LIVE)
    const at = await facts(page)
    assert(at.still && !at.canvas)
    return page
  },
  async 'the still comes while the pipelines compile: the live drop starts in its pose'() {
    const page = await open({ before: `
      for (const name of ['createRenderPipelineAsync', 'createRenderPipeline']) {
        const real = GPUDevice.prototype[name]
        if (name.endsWith('Async')) GPUDevice.prototype[name] = async function (d) { await new Promise((done) => setTimeout(done, 1500)); return real.call(this, d) }
      }` })
    await pause(1200)
    const before = await facts(page)
    assert(before.still && before.tick === undefined, JSON.stringify(before))
    await run(page, 'await drop.ready')
    const at = await facts(page)
    assert(!at.still && at.canvas && at.tick >= 109, JSON.stringify(at))
    return page
  },
  async 'a device that is lost, also in the start, gives the still, and it stays'() {
    for (const wait of ['', LIVE]) {
      const page = await open({ before: `Object.defineProperty(GPUDevice.prototype, 'lost', { value: new Promise((done) => { window.lose = () => done({ message: 'test' }) }) });` })
      if (!wait) await page.waitForFunction('drop.live')
      else await run(page, wait)
      await run(page, 'lose(); await drop.ready; await new Promise((done) => setTimeout(done, 200))')
      const at = await facts(page)
      assert(at.still && !at.canvas, JSON.stringify(at))
      await page.context().close()
    }
  },
  async 'a leave or a stop at each moment of the start gives the GPU back'() {
    for (const wait of [0, 5, 20, 40, 60, 90, 130, 200]) for (const kind of ['leave', 'stop']) {
      const page = await open({ before: `
        window.made = 0; window.gone = 0
        const ask = GPUAdapter.prototype.requestDevice, destroy = GPUDevice.prototype.destroy
        GPUAdapter.prototype.requestDevice = function (d) { made++; return ask.call(this, d) }
        GPUDevice.prototype.destroy = function () { gone++; return destroy.call(this) };` })
      await run(page, `await new Promise((done) => setTimeout(done, ${wait})); ${kind === 'stop' ? 'drop.stop()' : `dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))`}
        await new Promise((done) => setTimeout(done, 250))`)
      if (kind === 'stop') await run(page, `dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); await new Promise((done) => setTimeout(done, 250))`)
      const count = await run(page, 'return { made, gone, canvas: !!document.querySelector("canvas") }')
      assert(count.made === count.gone && !count.canvas, `${kind} after ${wait} ms: ${JSON.stringify(count)}`)
      assert.deepEqual(page.faults, [])
      await page.context().close()
    }
  },
  async 'less motion in the middle of the visit: the still comes'() {
    const page = await open()
    await run(page, LIVE)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await run(page, 'await new Promise((done) => setTimeout(done, 100))')
    const at = await facts(page)
    assert(at.still && !at.canvas)
    return page
  },
  async 'a fault in a frame gives the still'() {
    const page = await open()
    await run(page, LIVE)
    await run(page, `drop.live.game.frame = () => { throw Error('test') }; await new Promise((done) => setTimeout(done, 200))`)
    const at = await facts(page)
    assert(at.still && !at.canvas)
    page.faults = page.faults.filter((text) => !/test/.test(text))
    return page
  },
  async 'no frame outside the window, and none in a hidden tab'() {
    const page = await open()
    await run(page, LIVE)
    assert((await facts(page)).draws)
    const stands = async () => {
      await pause(200)
      const from = await facts(page)
      await pause(300)
      const to = await facts(page)
      return !to.draws && from.tick === to.tick
    }
    await run(page, 'scrollTo(0, 2000)')
    assert(await stands(), 'it draws outside the window')
    await run(page, 'scrollTo(0, 0)')
    await pause(200)
    assert((await facts(page)).draws, 'it does not draw again')
    await run(page, `Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`)
    assert(await stands(), 'it draws in a hidden tab')
    await run(page, `Object.defineProperty(document, 'hidden', { value: false }); document.dispatchEvent(new Event('visibilitychange'))`)
    await pause(200)
    assert((await facts(page)).draws)
    return page
  },
  async 'a vertical swipe scrolls the page, a horizontal one turns the drop, a tap closes it'() {
    const page = await open()
    await run(page, LIVE)
    await pause(1700)
    const cdp = await page.context().newCDPSession(page)
    const finger = async (points, wait = 16) => {
      for (const [i, [x, y]] of points.entries()) {
        await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] })
        await pause(wait)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const line = (x, y) => Array.from({ length: 14 }, (_, i) => [205 + x * i, 300 + y * i])
    await finger(line(0, -12))
    await pause(100)
    const up = await run(page, 'return scrollY')
    const after = await facts(page)
    assert(up > 60, `the page went ${up} px`)
    assert(after.state.gap > 0.99 && Math.abs(after.state.yaw) < 0.12, 'a scroll moved the drop')
    await run(page, 'scrollTo(0, 0)')
    await pause(400)
    await finger(line(12, 0))
    const turned = await facts(page)
    assert(turned.state.yaw > 0.3, `yaw ${turned.state.yaw}`)
    assert.equal(await run(page, 'return scrollY'), 0)
    await pause(2500)
    await finger([[205, 300], [205, 300]], 40)
    await pause(300)
    const shut = await facts(page)
    assert(shut.state.gap < 0.3 && shut.state.ripple > 0.3, JSON.stringify(shut.state))
    return page
  },
  async 'a new size, a leave and a return'() {
    const page = await open()
    await run(page, LIVE)
    await run(page, `document.querySelector('canvas').parentElement.style.width = '300px'; await new Promise((done) => setTimeout(done, 200))`)
    assert.equal(await run(page, `return document.querySelector('canvas').width`), 600)
    // The corners belong to the page.
    assert.equal(await run(page, `return document.elementFromPoint(20, 20).style.clipPath + document.elementFromPoint(290, 20).style.clipPath`), '')
    assert(await run(page, `return !!document.elementFromPoint(150, 220).style.clipPath`))
    await run(page, `dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))`)
    let at = await facts(page)
    assert(at.still && !at.canvas, 'the leave keeps the canvas')
    await run(page, `dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); ${LIVE}`)
    at = await facts(page)
    assert(at.canvas && !at.still)
    return page
  },
  async 'a piece below starts near the screen, opens when it is seen, follows the mouse, and ends when it is far'() {
    const page = await open({ touch: false, before: BELOW })
    const go = (y, wait) => run(page, `scrollTo(0, ${y}); await new Promise((done) => setTimeout(done, ${wait}))`)
    await pause(600)
    let at = await facts(page)
    assert(at.still && !at.canvas, `it starts far from the screen: ${JSON.stringify(at)}`)
    await go(2900, 100)
    await page.waitForFunction('drop.live')
    await pause(1200)
    at = await facts(page)
    assert(!at.draws && at.state.tick === 0 && !at.still, `it opens before a visitor sees it: ${JSON.stringify(at)}`)
    await go(4000, 400)
    at = await facts(page)
    assert(at.draws && at.state.tick > 0 && at.state.tick < 108, JSON.stringify(at))
    await pause(1800)
    await page.mouse.move(120, 250)
    await page.mouse.move(110, 240, { steps: 4 })
    await pause(900)
    at = await facts(page)
    assert(at.state.cut < 0.42, `the cut does not follow the mouse: ${at.state.cut}`)
    await page.mouse.move(5, 60)
    await pause(2500)
    assert(Math.abs((await facts(page)).state.cut - 0.5) < 0.02, 'the cut does not come back')
    await go(0, 300)
    at = await facts(page)
    assert(at.still && !at.canvas, `it keeps its memory when it is far: ${JSON.stringify(at)}`)
    return page
  },
  async 'a visitor who jumps to a piece below sees its still, and it goes on from there'() {
    const page = await open({ touch: false, before: BELOW })
    await run(page, 'scrollTo(0, 4000)')
    const empty = await run(page, `
      let empty = 0
      for (let i = 0; i < 90 && !drop.live; i++) { if (getComputedStyle(document.querySelector('img')).visibility !== 'visible') empty++; await new Promise(requestAnimationFrame) }
      return empty`)
    assert.equal(empty, 0)
    await run(page, 'await drop.ready')
    const at = await facts(page)
    assert(at.canvas && !at.still && at.state.tick >= 109, JSON.stringify(at))
    return page
  },
  async 'a visitor who comes before a piece below is ready sees no empty box'() {
    const page = await open({ touch: false, before: BELOW, slow: 900 })
    await run(page, 'scrollTo(0, 2900); await new Promise((done) => setTimeout(done, 300))')
    assert(!(await facts(page)).tick, 'it is ready too soon for this check')
    const empty = await run(page, `
      scrollTo(0, 4000)
      let empty = 0
      while (!drop.live) { if (getComputedStyle(document.querySelector('img')).visibility !== 'visible') empty++; await new Promise(requestAnimationFrame) }
      return empty`)
    assert.equal(empty, 0)
    return page
  },
  async 'a visitor who stops with a small part of a piece below on the screen sees it open too'() {
    const page = await open({ touch: false, before: BELOW })
    await run(page, 'scrollTo(0, 2900)')
    await page.waitForFunction('drop.live')
    await run(page, 'scrollTo(0, 3440); await new Promise((done) => setTimeout(done, 900))')
    const at = await facts(page)
    assert(at.draws && at.state.tick > 10, JSON.stringify(at))
    return page
  },
  async 'the first piece ends when it is far, and it comes back in its rest pose'() {
    const page = await open()
    await run(page, `${LIVE}; document.body.style.height = '9000px'; scrollTo(0, 8000); await new Promise((done) => setTimeout(done, 300))`)
    let at = await facts(page)
    assert(at.still && !at.canvas, `it keeps its memory: ${JSON.stringify(at)}`)
    await run(page, 'scrollTo(0, 0)')
    await page.waitForFunction('drop.live')
    await run(page, LIVE)
    at = await facts(page)
    assert(at.canvas && !at.still && at.tick >= 109, JSON.stringify(at))
    return page
  },
  async 'the jump is a button: a finger and a key start it, and it has a name'() {
    const page = await open({ before: "window.more = { program: '../../live/game.wasm', piece: 5, rest: 61, form: 'none', tap: 'Tap to jump' };" })
    await run(page, LIVE)
    // Both on the ground, and no jump of its own soon: the first press gives that.
    const button = page.getByRole('button', { name: 'Tap to jump' }), events = async () => (await facts(page)).state.events
    await button.focus()
    for (const press of [() => page.keyboard.press('Space'), () => page.keyboard.press('Space'), () => page.touchscreen.tap(100, 100)]) {
      await pause(1000)
      const from = await events()
      await press()
      await pause(150)
      assert.equal(await events(), from + 1, String(press))
    }
    return page
  },
  async 'a finger takes the head from a mouse that rests on it'() {
    const page = await open({ before: BELOW })
    await run(page, 'scrollTo(0, 4000); await drop.ready; await new Promise((done) => setTimeout(done, 1200))')
    await page.mouse.move(200, 450)
    await page.mouse.move(205, 450)
    await pause(700)
    const from = (await facts(page)).state.cut
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 260 }] })
    await pause(900)
    const to = (await facts(page)).state.cut
    assert(Math.abs(from - 0.5) < 0.03 && to < 0.42, `the cut: ${from}, then ${to}`)
    return page
  },
  async 'two pieces on one screen: both live'() {
    const page = await open()
    await run(page, `
      const place = document.body.appendChild(document.createElement('div'))
      place.style.cssText = 'width:300px;height:180px'
      const { mount } = await import('/drop/assets/mount.js')
      window.other = mount(place, { program: '../../live/game.wasm', piece: 3 })
      await Promise.all([drop.ready, other.ready]); await new Promise((done) => setTimeout(done, 2300))`)
    assert.deepEqual(await run(page, 'return [drop, other].map(({ live }) => live.draws() && live.game.ticks() > 109)'), [true, true])
    await run(page, 'other.stop(); await new Promise((done) => setTimeout(done, 100))')
    assert((await facts(page)).draws)
    return page
  },
}

async function measure() {
  // The largest size on the page, and the size of the brief.
  for (const [width, height] of [[620, 758], [736, 900]]) {
    const page = await open({ width, height, touch: false, before: 'window.more = { timing: true, scale: 2 };' })
    await run(page, 'await drop.ready')
    console.log(`${width * 2} x ${height * 2}. The first picture: ${Math.round(await run(page, 'return performance.now()'))} ms after the start of the visit, with the files on this Mac`)
    await pause(2000)
    // The clock of the GPU changes with its load, so one reading says little.
    const read = async (name) => {
      const all = []
      for (let i = 0; i < 6; i++) {
        await run(page, 'drop.live.decoder.meanTimes()')
        await pause(1500)
        all.push((await run(page, 'return drop.live.decoder.meanTimes()')).ms.total)
      }
      console.log(`  ${name}: ${all.map((ms) => ms.toFixed(2)).join(' ')} ms`)
    }
    await read('rest')
    await page.mouse.move(width * 0.4, height * 0.5); await page.mouse.down(); await page.mouse.move(width * 0.7, height * 0.5, { steps: 20 })
    await read('turned to the front')
    await page.context().close()
  }
}

/** WebKit runs a shader for each sample. The phone has at most 325 x 397 at 2x. */
const measureSafari = () => withSafari(async ({ open: visit, run: inside, size }) => {
    for (const [width, height, scale] of [[325, 397, 2], [620, 758, 2]]) {
      await size(width, height)
      await visit(server.base)
      await inside(`window.more = { timing: true, scale: ${scale} }; ${START}`)
      await inside('await drop.ready; await new Promise((done) => setTimeout(done, 2500))')
      const all = []
      for (let i = 0; i < 4; i++) {
        await inside('drop.live.decoder.meanTimes(); await new Promise((done) => setTimeout(done, 1500))')
        all.push(await inside('return drop.live.decoder.meanTimes()'))
      }
      console.log(`WebKit, ${width * scale} x ${height * scale}, rest: ${all.map((t) => t.ms?.total?.toFixed(2)).join(' ')} ms, ${all[0].n} readings each`)
      await inside('drop.stop()')
    }
  }, 45)

/** WebKit has no finger here, so this reads the picture, the pause and the end. */
const safari = () => withSafari(async ({ open: visit, run: inside, size, shot }) => {
  await size(410, 700)
  await visit(server.base)
  await inside(START)
  await inside('await drop.ready; await new Promise((done) => setTimeout(done, 2500))')
  await mkdir(join(root, '.build/drop'), { recursive: true })
  await shot(join(root, '.build/drop/webkit.png'))
  const at = await inside(`return { gpu: !!navigator.gpu, canvas: !!document.querySelector('canvas'), still: !!document.querySelector('img'), tick: drop.live?.game.ticks() }`)
  console.log('  WebKit', JSON.stringify(at))
  assert(at.gpu && at.canvas && !at.still && at.tick > 60)
  await inside('scrollTo(0, 2000); await new Promise((done) => setTimeout(done, 300))')
  const from = await inside('return drop.live.game.ticks()')
  await pause(300)
  assert.equal(await inside('return drop.live.game.ticks()'), from)
  await inside('drop.stop()')
}, 40)

let bad = 0
try {
  if (o.measure) await (o.measure === 'webkit' ? measureSafari : measure)()
  else {
    const all = Object.entries(checks).map(([name, check]) => [name, async () => {
      const page = await check()
      if (!page) return
      assert.deepEqual(page.faults, [])
      await page.context().close()
    }])
    for (const [name, check] of [...all, ['WebKit draws it, and it stops outside the window', safari]]) {
      try { await check(); console.log(`ok: ${name}`) } catch (e) { bad++; console.error(`FAILED: ${name}\n  ${e.message}`) }
    }
  }
} finally {
  await browser.close()
  server.close()
}
process.exitCode = bad ? 1 : 0
