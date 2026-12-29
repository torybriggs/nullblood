// GPU time by pass and the numbers of the dense meshes, for some sets of knobs, in one hold of the GPU.
// tools/gpu node bench/dense.mjs <game> <device>[@quality] <tick> "name:knob=1,knob=2" ...      Run tools/build <game> first.
// `gpu` is from the start of the first pass to the end of the last. `serial` is from the submit to the end.
import { openGame } from '../tools/lib/browser.mjs'
const [game, screen, tick, ...sets] = process.argv.slice(2)
const [device, quality = 2] = screen.split('@')
const { browser, page, errors } = await openGame(game, { device, query: `paused&quality=${quality}` })
let last = ''
page.on('console', (m) => { if (m.text().startsWith('clusters')) last = m.text() })
try {
  await page.evaluate((n) => nullblood.step(n), Number(tick))
  for (const set of sets) {
    const [name, knobs = ''] = set.split(':')
    const result = await page.evaluate(async (knobs) => {
      const app = window.nullblood
      for (const pair of knobs.split(',').filter(Boolean)) { const [n, v] = pair.split('='); app.tune(n, Number(v)) }
      const samples = {}, serial = []
      for (let i = -12; i < 24; i++) {
        app.step(1)
        const start = performance.now()
        app.draw(); await app.idle()
        if (i >= 0) serial.push(performance.now() - start)
        await new Promise((r) => setTimeout(r, 0))
        if (i >= 0) for (const [pass, ms] of Object.entries(app.perf().gpuMs)) (samples[pass] ??= []).push(ms)
      }
      const middle = (v) => +v.sort((a, b) => a - b)[v.length >> 1].toFixed(2)
      const times = Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, middle(v)]))
      const { total, ...passes } = times
      return { gpu: total, serial: middle(serial), passes }
    }, knobs)
    console.log(name, JSON.stringify(result), last)
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 }
} finally { await browser.close() }
