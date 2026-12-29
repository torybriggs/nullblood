// Run under tools/gpu after tools/build labpost.
// The first argument selects the quality. Remaining arguments are toggle keys.
import { openGame } from '../../tools/lib/browser.mjs'
const [quality = '2', ...keys] = process.argv.slice(2)
const phone = Number(quality) < 2
const device = process.env.PHONE || phone ? 'phone-large-land' : 'desktop-hi'
const { browser, page, errors } = await openGame('labpost', {
  device, size: process.env.UHD ? [3840,2160] : undefined, query: `paused&seed=${process.env.LAB_SEED ?? 4}&quality=${quality}&scale=${process.env.PHONE ? 2 : phone ? 1.25 : 1}`
})
try {
  const result = await page.evaluate(async keys => {
    const app = window.nullblood
    for (const key of keys) app.key(key, true)
    app.step(1)
    for (const key of keys) app.key(key, false)
    const samples = {}
    for (let i = -12; i < 61; i++) {
      app.step(1)
      app.draw()
      await app.idle()
      // Let the asynchronous timestamp read complete before the next frame.
      await new Promise(resolve => setTimeout(resolve, 0))
      if (i >= 0) for (const [pass, ms] of Object.entries(app.perf().gpuMs)) {
        (samples[pass] ??= []).push(ms)
      }
    }
    const times = {}
    for (const [label, values] of Object.entries(samples)) {
      values.sort((a, b) => a - b)
      times[label] = { median: values[30], p95: values[57] }
    }
    const canvas = document.querySelector('canvas')
    return { width: canvas.width, height: canvas.height, env: app.env, state: app.state(), times }
  }, keys)
  if (errors.length || result.env.fallback || !result.times.present) throw Error(errors.join('\n') || 'Need hardware timestamps')
  console.log(JSON.stringify(result))
} finally {
  await browser.close()
}
