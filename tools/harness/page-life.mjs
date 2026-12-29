// tools/build spin && node tools/harness/page-life.mjs [case ...]
// Hold one browser promise at a time. Leave the page before the host gets its result.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { openChrome } from '../lib/browser.mjs'
import { root, TYPES } from '../lib/files.mjs'
import { underGPU } from './run.mjs'

await underGPU()

function instrument(test) {
  const log = window.probe = { devices: 0, destroyed: 0, canvases: 0, audio: 0, nodes: 0, late: 0, reports: [], errors: [] }
  log.id = crypto.randomUUID()
  if (test === 'history') {
    const record = (kind, data) => {
      const trace = JSON.parse(sessionStorage.trace || '[]')
      trace.push({ id: log.id, kind, data })
      sessionStorage.trace = JSON.stringify(trace)
    }
    addEventListener('pageshow', e => record('show', e.persisted))
    addEventListener('pagehide', e => record('hide', e.persisted))
    addEventListener('unhandledrejection', e => record('rejection', String(e.reason)))
    navigator.sendBeacon = (_, body) => { record('final', JSON.parse(body).errors); return true }
    return
  }
  let release
  const gate = new Promise(resolve => { release = resolve })
  log.release = release
  const hold = async (name, value) => {
    if (test === name) { log.held = name; await gate }
    return value
  }
  function wrap(target, key, fn) {
    const original = target[key]
    target[key] = function (...args) { return fn(original.apply(this, args), ...args) }
  }
  wrap(navigator.gpu, 'requestAdapter', async p => hold('adapter', await p))
  wrap(GPUAdapter.prototype, 'requestDevice', async p => {
    const device = await p
    log.devices++
    log.timing = device.features.has('timestamp-query')
    if (test === 'loss') {
      const lost = new Promise(resolve => { log.lose = () => resolve({ reason: 'unknown', message: 'test loss' }) })
      Object.defineProperty(device, 'lost', { value: lost })
    }
    return hold('device', device)
  })
  wrap(GPUDevice.prototype, 'destroy', () => { log.destroyed++ })
  wrap(GPUCanvasContext.prototype, 'configure', () => { log.canvases++ })
  wrap(GPUCanvasContext.prototype, 'unconfigure', () => { log.canvases-- })
  wrap(GPUQueue.prototype, 'submit', () => { if (log.left) log.late++ })
  wrap(window, 'fetch', async (p, url) => {
    if (log.left) log.late++
    const result = await p
    if (String(url).endsWith('synth.wasm')) return hold('synth', result)
    if (String(url).endsWith('audio.js')) return hold('source', result)
    if (String(url).endsWith('game.wasm')) {
      wrap(result, 'arrayBuffer', async data => hold('bytes', await data))
      return hold('fetch', result)
    }
    return result
  })
  wrap(WebAssembly, 'instantiate', async p => {
    const result = await p
    if (result.instance?.exports.nullblood_open) {
      return hold('wasm', result)
    }
    return result
  })
  wrap(GPUDevice.prototype, 'createRenderPipelineAsync', async p => hold('pipeline', await p))
  wrap(GPUBuffer.prototype, 'mapAsync', async p => hold('map', await p))
  wrap(GPUQueue.prototype, 'onSubmittedWorkDone', async p => hold('frame', await p))
  wrap(Worklet.prototype, 'addModule', async p => {
    await p
    log.moduleReady = true
    return hold('audio')
  })
  for (const [name, field] of [['AudioContext', 'audio'], ['AudioWorkletNode', 'nodes']]) {
    window[name] = new Proxy(window[name], { construct(target, args) {
      log[field]++
      return Reflect.construct(target, args)
    } })
  }
  wrap(AudioContext.prototype, 'close', p => { log.audio--; return p })
  navigator.sendBeacon = (_, body) => {
    if (test === 'beacon') throw new TypeError('test beacon failure')
    log.reports.push(JSON.parse(body))
    return true
  }
  addEventListener('unhandledrejection', e => log.errors.push(String(e.reason)))
  addEventListener('error', e => log.errors.push(e.message))
  log.visibility = hidden => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }
  log.leave = () => {
    log.left = true
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
  }
}

// With the page cache on, Chrome can send pagehide twice for the same document.
// The second exit is from the reload after a persisted pageshow.
async function history(page, url, play) {
  await play()
  const initial = await page.evaluate(() => probe.id)
  await page.mouse.click(120, 150)
  await page.waitForFunction(() => nullblood.audio.state() === 'running')
  await page.goto('http://localhost/other')
  await page.goBack({ waitUntil: 'commit' })
  await page.waitForFunction(id => window.probe?.id !== id && document.body?.dataset.state === 'play', initial)
  const trace = await page.evaluate(() => JSON.parse(sessionStorage.trace))
  const first = trace.filter(e => e.id === initial)
  console.log('Page cache restored:', first.some(e => e.kind === 'show' && e.data))
  assert.equal(await page.evaluate(() => nullblood.audio.state()), 'off')
  await page.mouse.click(120, 150)
  await page.waitForFunction(() => nullblood.audio.state() === 'running')
  for (const seed of [2, 3]) await page.goto(url + '&seed=' + seed, { waitUntil: 'domcontentloaded' })
  await play()
  assert.equal(await page.evaluate(() => nullblood.snapshot().seed), 3)
  assert.deepEqual(first.filter(e => e.kind === 'final').map(e => e.data), [[]])
  assert.deepEqual(first.filter(e => e.kind === 'rejection'), [])
}

const tests = process.argv.slice(2)
if (!tests.length) tests.push('adapter', 'device', 'fetch', 'bytes', 'wasm', 'pipeline', 'map', 'frame', 'audio', 'source', 'synth', 'return', 'fold', 'loss', 'history')
const browser = await openChrome(['--enable-unsafe-webgpu'], { ignoreDefaultArgs: ['--disable-back-forward-cache'] })
try {
  for (const test of tests) {
    const page = await browser.newPage({ viewport: { width: 320, height: 480 } })
    page.setDefaultTimeout(3500)
    try {
      await page.route('http://localhost/**', async route => {
        const path = new URL(route.request().url()).pathname
        if (path === '/other') return route.fulfill({ contentType: 'text/html', body: '<title>Other</title>' })
        try {
          const body = await readFile(join(root, 'dist', path))
          await route.fulfill({ body, contentType: TYPES[extname(path)] })
        } catch { await route.fulfill({ status: 404 }) }
      })
      await page.addInitScript(instrument, test === 'fold' ? 'pipeline' : test)
      const url = 'http://localhost/spin/index.html?quality=low&telemetry=0'
      await page.goto(url)
      const play = () => page.waitForFunction(() => document.body.dataset.state === 'play')
      const held = () => page.waitForFunction(() => window.probe.held)
      const tick = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      if (test === 'history') {
        await history(page, url, play)
        console.log('PASS', test)
        continue
      }
      const sound = ['audio', 'source', 'synth'].includes(test)
      if (test === 'map') {
        await page.waitForFunction(() => probe.devices)
        if (!await page.evaluate(() => probe.timing)) { console.log('SKIP map, no timestamp query'); continue }
      }
      if (sound || test === 'loss' || test === 'return' || test === 'beacon') {
        await play()
        if (sound) {
          await page.mouse.click(140, 210)
          await held()
          await page.waitForFunction(() => probe.audio === 1)
          if (test === 'synth') await page.waitForFunction(() => probe.moduleReady)
        }
      } else await held()

      if (test === 'fold') {
        await page.setViewportSize({ width: 480, height: 320 })
        await page.evaluate(() => { probe.visibility(true); probe.release(); probe.visibility(false) })
        await play()
        await page.waitForFunction(() => {
          const canvas = document.querySelector('canvas')
          return canvas.width === 480 && canvas.height === 320 && nullblood.perf().ticks > 0
        })
      }
      if (test === 'loss') {
        await page.evaluate(() => probe.lose())
        await page.waitForFunction(() => document.querySelector('output').textContent.includes('test loss'))
        await Promise.all([page.waitForEvent('load'), page.mouse.click(160, 200)])
        await play()
      }
      if (test === 'return') {
        await page.evaluate(() => { probe.visibility(true); probe.visibility(false) })
        await tick()
        if (await page.evaluate(() => probe.destroyed || !probe.reports.length)) throw Error('visibility change ended play or missed the record')
      }
      await page.evaluate(() => { probe.leave(); probe.release() })
      // A cancelled start can leave window.ready pending forever. Let browser tasks drain.
      await tick()
      await tick()
      const result = await page.evaluate(() => ({
        devices: probe.devices - probe.destroyed, canvases: probe.canvases, audio: probe.audio, late: probe.late,
        lateNodes: ['audio', 'source', 'synth'].includes(probe.held) ? probe.nodes : 0,
        errors: [...probe.errors, ...probe.reports.flatMap(r => r.errors), document.querySelector('output').textContent].filter(Boolean),
      }))
      if (test === 'return') {
        await Promise.all([page.waitForEvent('load'), page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))])
        await play()
        await page.mouse.click(160, 200)
        await page.waitForFunction(() => nullblood.audio.state() === 'running' && probe.nodes === 1)
      }
      if (result.errors.length || Object.values(result).some(x => typeof x === 'number' && x !== 0)) throw Error(JSON.stringify(result))
      console.log('PASS', test)
    } catch (error) { console.error('FAIL', test, error.message.slice(0, 500)); process.exitCode = 1 }
    finally { await page.close() }
  }
} finally { await browser.close() }
