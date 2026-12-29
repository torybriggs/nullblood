// GPU time by pass and one picture: tools/gpu node games/lab3d/measure.mjs <quality> <device> [out.png] [knob=value,...]
// NIGHT=1 presses Space first. Run tools/build lab3d first. Passes can overlap on the GPU, so the sum is an upper limit.
import { writeFile } from 'node:fs/promises'
import { openGame } from '../../tools/lib/browser.mjs'
const [quality = '2', device = 'desktop-hi', out, tune = ''] = process.argv.slice(2)
const { browser, page, errors } = await openGame(process.env.GAME ?? 'lab3d', { device, query: `paused&quality=${quality}` })
try {
  const night = !!process.env.NIGHT
  if (night) { await page.keyboard.down('Space'); await page.evaluate(() => window.nullblood.step(2)); await page.keyboard.up('Space') }
  const result = await page.evaluate(async ({ tune, night }) => {
    const app = window.nullblood
    for (const pair of tune.split(',').filter(Boolean)) { const [n, v] = pair.split('='); app.tune(n, Number(v)) }
    app.step(night ? 330 : 60)
    const samples = {}
    for (let i = -10; i < 40; i++) {
      app.step(1); app.draw(); await app.idle()
      await new Promise((r) => setTimeout(r, 0))
      if (i >= 0) for (const [pass, ms] of Object.entries(app.perf().gpuMs)) (samples[pass] ??= []).push(ms)
    }
    const times = {}
    let sum = 0
    for (const [pass, v] of Object.entries(samples)) { v.sort((a, b) => a - b); times[pass] = +v[v.length >> 1].toFixed(3); sum += times[pass] }
    const c = document.querySelector('canvas')
    return { size: `${c.width}x${c.height}`, sum: +sum.toFixed(2), times, image: await app.capture() }
  }, { tune, night })
  if (out) await writeFile(out, Buffer.from(result.image.split(',')[1], 'base64'))
  delete result.image
  console.log(device, `quality ${quality}`, JSON.stringify(result))
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 }
} finally { await browser.close() }
