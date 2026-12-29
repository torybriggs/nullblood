// The cost of a crowd in Folly, with the GPU alone: tools/gpu node bench/walk/crowd.mjs [--device phone-large-land] [--quality 1]
// `rules`: one tick. `picture`: the processor for one frame. `gpu`: all passes of one frame. Milliseconds, the median. Build labwalk first.
import { parseArgs } from 'node:util'
import { openGame } from '../../tools/lib/browser.mjs'

const { values: o } = parseArgs({ options: { device: { type: 'string', default: 'phone-large-land' }, quality: { type: 'string', default: '1' }, crowds: { type: 'string', default: '0,3,100,300' } } })
const { page, browser, errors } = await openGame('labwalk', { device: o.device, query: `paused&pace=1&quality=${o.quality}&scale=2&readback=1`, flags: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] })
try {
  const rows = await page.evaluate(async (crowds) => {
    const median = (list) => +list.toSorted((a, b) => a - b)[list.length >> 1].toFixed(3)
    const rows = []
    for (const crowd of crowds) {
      nullblood.tune('crowd', crowd)
      nullblood.step(120)
      const rules = [], picture = [], gpu = []
      let last
      const end = performance.now() + 3500
      for (let i = 0; performance.now() < end; i++) {
        const a = performance.now()
        for (let k = 0; k < 20; k++) nullblood.step(1)
        const b = performance.now()
        for (let k = 0; k < 4; k++) nullblood.draw()
        const c = performance.now()
        await nullblood.idle()
        if (i < 8) continue
        rules.push((b - a) / 20); picture.push((c - b) / 4)
        const { gpuMs } = nullblood.perf()
        if (gpuMs !== last && gpuMs?.total) gpu.push(gpuMs.total)
        last = gpuMs
      }
      rows.push({ crowd, rules: median(rules), picture: median(picture), gpu: gpu.length ? median(gpu) : null, frames: gpu.length })
    }
    return rows
  }, o.crowds.split(',').map(Number))
  if (errors.length) throw Error(errors[0])
  console.log(o.device, 'quality', o.quality)
  console.table(rows)
} finally { await browser.close() }
