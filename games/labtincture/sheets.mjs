#!/usr/bin/env node
// One sheet of six moments for each effect of the gallery: node games/labtincture/sheets.mjs [number...] [--device phone] [--quality 1] [--out DIR] [--built]
// The first moment is the place with no effect. The ticks are always the same, and each effect starts in a new run, so two sheets are equal if the code is.
import { join } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { openGame } from '../../tools/lib/browser.mjs'
import { build, save, underGPU } from '../../tools/harness/run.mjs'

const BEFORE = 10 // Pictures before each moment: the smoothing over time needs them.
// The moments of each effect. The first is for the place with no effect, and the last one shows a detail, so it is near the strongest moment.
const SLOW = [60, 30, 66, 110, 150, 196]
const MOMENTS = {
  shock: [40, 26, 30, 38, 50, 33], heat: SLOW, water: SLOW, speed: SLOW, pixels: SLOW, colors: SLOW, halftone: SLOW, tube: SLOW,
  glitch: [60, 44, 58, 74, 95, 102], damage: [60, 14, 30, 58, 68, 56], hit: [40, 24, 26, 28, 32, 25], own: [60, 30, 48, 66, 110, 35],
  // The guises.
  struck: [40, 24, 26, 28, 34, 27], rim: SLOW, frost: SLOW, wet: SLOW, snow: SLOW, stone: SLOW, hologram: SLOW, shield: [60, 30, 64, 72, 90, 80],
  burn: [60, 30, 66, 110, 150, 120], fade: SLOW,
}
const names = Object.keys(MOMENTS)

const { positionals, values: o } = args(import.meta.url, {
  allowPositionals: true,
  options: { device: { type: 'string', default: 'desktop' }, quality: { type: 'string' }, out: { type: 'string', default: '.build/tincture' }, built: { type: 'boolean', default: false } },
})
if (!process.env.ICHOR_GPU_PID) build('labtincture', o.built)
await underGPU(['--built'], true)
const list = positionals.length ? positionals.map(Number) : names.map((_, i) => i + 1)
const start = performance.now()
const { browser, page, errors } = await openGame('labtincture', { device: o.device, query: 'paused' + (o.quality ? `&quality=${o.quality}` : '') })
try {
  for (const effect of list) {
    const name = names[effect - 1]
    const png = await page.evaluate(async ({ effect, moments, before, detail }) => {
      const app = nullblood, canvas = document.querySelector('canvas')
      // A knob keeps its value after a reset, so each run sets all of them.
      const open = async (off) => {
        app.reset(1)
        for (const [name, value] of Object.entries({ effect, words: 0, off })) app.tune(name, value)
        app.step(1)
        await app.idle() // The models.
      }
      await open(0)
      const tall = canvas.height > canvas.width, cols = tall ? 6 : 3
      const w = tall ? 400 : 800, h = Math.round(w * canvas.height / canvas.width)
      const sheet = document.createElement('canvas')
      sheet.width = w * cols
      sheet.height = h * moments.length / cols
      const ctx = sheet.getContext('2d', { alpha: false })
      let now = 1
      // In the order of time, and the one with no effect comes last, in a new run.
      const order = [...moments.keys()].slice(1).sort((a, b) => moments[a] - moments[b])
      for (const i of [...order, 0]) {
        if (i === 0) {
          await open(1)
          now = 1
        }
        const first = Math.max(moments[i] - before, now + 1)
        if (first - now > 1) app.step(first - now - 1)
        now = Math.max(now, first - 1)
        while (now < moments[i]) { app.step(1); app.draw(); now++; await app.idle() }
        await app.still()
        const image = new Image()
        image.src = await app.capture()
        await image.decode()
        // The last cell shows the pixels of the picture as they are, because fine patterns do not survive a smaller size.
        const last = i === moments.length - 1, scale = last ? 1 : image.width / w
        const x = last ? (image.width - w) * detail[0] : 0, y = last ? (image.height - h) * detail[1] : 0
        ctx.drawImage(image, x, y, w * scale, h * scale, i % cols * w, Math.floor(i / cols) * h, w, h)
        ctx.font = 'bold 15px monospace'
        ctx.fillStyle = '#000'
        ctx.fillRect(i % cols * w, Math.floor(i / cols) * h, last ? 190 : 92, 22)
        ctx.fillStyle = '#fff'
        ctx.fillText(i ? `tick ${moments[i]}${last ? ', all pixels' : ''}` : 'without', i % cols * w + 8, Math.floor(i / cols) * h + 16)
      }
      return sheet.toDataURL('image/png')
    }, { effect, moments: MOMENTS[name], before: BEFORE, detail: name === 'damage' ? [0, 1] : [0.42, 0.3] })
    save(join(o.out, `${name}${o.device === 'desktop' ? '' : '-' + o.device}.png`), Buffer.from(png.split(',')[1], 'base64'))
  }
  if (errors.length) throw Error(errors.join('\n'))
  console.log(`${list.length} sheets in ${o.out}, ${((performance.now() - start) / 1000).toFixed(1)} s`)
} finally { await browser.close() }
