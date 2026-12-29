// The cost of the crowd and of the land with four materials, with the GPU alone: tools/gpu node bench/crowd/lab.mjs [safari]
// Build labcrowd and labland first. Milliseconds, the median of 3 s for each row, a canvas of 1902x1074, quality 1.
// With `safari` Chrome draws the form of the picture that a Scene has in Safari, thus on the phone: 1 sample at each pixel of the canvas, and a filter.
// Without it: 4 samples at 1.25 pixels for each point. `scene` is the size of the 3D picture.
// `rules`: one tick. `picture`: the processor for one frame. `gpu`: all passes of one frame. `sum` is the three together.
import { openGame } from '../../tools/lib/browser.mjs'

const views = [
  ['labcrowd', 'over the square, 1,000', { view: 0, turn: 0.6, height: 0.5, shown: 1000, near: 60 }],
  ['labcrowd', 'in the crowd, 1,000', { view: 1, turn: 0.6, height: 0.24, shown: 1000, near: 60 }],
  ['labcrowd', 'in the crowd, all far', { view: 1, turn: 0.6, height: 0.24, shown: 1000, near: 0 }],
  ['labcrowd', 'in the crowd, 0 people', { view: 1, turn: 0.6, height: 0.24, shown: 0, near: 0 }],
  ['labland', 'on the way', { view: 0 }],
  ['labland', 'over the valley', { view: 1 }],
  ['labland', 'the ground, near', { view: 2 }]
]
const rows = []
// `FACTS` in host/main.js looks at this name.
const init = process.argv[2] === 'safari' ? `Object.defineProperty(Navigator.prototype, 'vendor', { get: () => 'Apple Computer, Inc.' })` : undefined
for (const game of ['labcrowd', 'labland']) {
  const { page, browser, errors } = await openGame(game, { device: 'phone-large-land', init, query: 'paused&pace=1&quality=1&scale=2&readback=1', flags: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] })
  try {
    for (const [name, view, tune] of views) {
      if (name !== game) continue
      rows.push(await page.evaluate(async ([view, tune]) => {
        const median = (list) => list.length ? +list.toSorted((a, b) => a - b)[list.length >> 1].toFixed(2) : null
        for (const [k, v] of Object.entries(tune)) nullblood.tune(k, v)
        nullblood.step(600)
        const rules = [], picture = [], gpu = []
        let last
        const end = performance.now() + 3000
        for (let i = 0; performance.now() < end; i++) {
          const a = performance.now()
          for (let k = 0; k < 4; k++) nullblood.step(1)
          const b = performance.now()
          for (let k = 0; k < 2; k++) nullblood.draw()
          const c = performance.now()
          await nullblood.idle()
          if (i < 8) continue
          rules.push((b - a) / 4); picture.push((c - b) / 2)
          const { gpuMs } = nullblood.perf()
          if (gpuMs !== last && gpuMs?.total) gpu.push(gpuMs.total)
          last = gpuMs
        }
        const canvas = document.querySelector('canvas')
        const row = { view, canvas: `${canvas.width}x${canvas.height}`, scene: `${nullblood.perf().sceneWidth}x${nullblood.perf().sceneHeight}`, rules: median(rules), picture: median(picture), gpu: median(gpu), frames: gpu.length }
        row.sum = +(row.rules + row.picture + (row.gpu ?? NaN)).toFixed(2)
        return row
      }, [view, tune]))
    }
    if (errors.length) throw Error(errors[0])
  } finally { await browser.close() }
}
console.table(rows)
