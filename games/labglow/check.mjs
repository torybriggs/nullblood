// Proof for the light probes: tools/gpu --share node games/labglow/check.mjs [quality] [picture directory]. Run tools/build labglow first.
// 1. No light goes through walls: the lamp is off, so a closed room must be black, and an open door must light it.
// 2. No flicker: with a world that stands still, two frames that follow each other must have the same light.
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { openGame } from '../../tools/lib/browser.mjs'

const [quality = 'high', out = `.build/glow-${quality}`] = process.argv.slice(2)
await mkdir(out, { recursive: true })
const { browser, page, errors } = await openGame('labglow', { size: [960, 540], query: `paused&quality=${quality}` })
try {
  const r = await page.evaluate(async () => {
    const app = window.nullblood
    /** 8-bit values of the picture without the text at its bottom. */
    const pixels = async (url) => {
      const image = new Image()
      image.src = url
      await image.decode()
      const c = new OffscreenCanvas(960, 432).getContext('2d')
      c.drawImage(image, 0, 0)
      return c.getImageData(0, 0, 960, 432).data
    }
    const mean = (p) => { let s = 0; for (let i = 0; i < p.length; i += 4) s += p[i] + p[i + 1] + p[i + 2]; return s / p.length * 4 / 3 }
    const at = async (ticks, knobs, draws = 60) => {
      app.reset(1)
      for (const [k, v] of Object.entries({ camera: 3, lamp: 5, gain: 1, ...knobs })) app.tune(k, v)
      app.step(ticks)
      for (let i = 0; i < draws; i++) { app.draw(); await app.idle() }
      return await app.capture()
    }
    const pictures = {}, light = {}, still = {}
    for (const [name, ticks, knobs] of [['closed', 60, { lamp: 0 }], ['closed-off', 60, { lamp: 0, gain: 0 }], ['open', 560, { lamp: 0 }]]) {
      pictures[name] = await at(ticks, knobs)
      light[name] = +mean(await pixels(pictures[name])).toFixed(2)
    }
    // The change of each block of 16 x 16 pixels between two frames, as the median of its pixels:
    // the anti-aliasing moves the bright edges, but an edge has few pixels in a block.
    const change = async (gain) => {
      let before = await pixels(await at(560, { gain }, 90))
      const worst = new Float64Array(60 * 27)
      for (let i = 0; i < 16; i++) {
        const now = await pixels(await app.capture())
        for (let b = 0; b < worst.length; b++) {
          const steps = new Int16Array(256)
          for (let k = 0; k < 256; k++) { const at = (((b / 60 | 0) * 16 + (k >> 4)) * 960 + b % 60 * 16 + k % 16) * 4 + 1; steps[k] = now[at] - before[at] }
          worst[b] = Math.max(worst[b], Math.abs(steps.sort()[128]))
        }
        before = now
      }
      return { mean: +(worst.reduce((a, b) => a + b) / worst.length).toFixed(2), worst: Math.max(...worst), over_1: worst.filter((v) => v > 1).length }
    }
    still.probes = await change(1)
    still.sky = await change(0)
    return { pictures, light, still }
  })
  for (const [name, url] of Object.entries(r.pictures)) await writeFile(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'))
  console.log(JSON.stringify({ light: r.light, still: r.still }))
  assert(r.light.closed < 3, 'light comes through the walls of a closed room')
  assert(r.light.open > 20 * Math.max(r.light.closed, 0.5), 'the open door does not light the room')
  assert(r.still.probes.worst <= Math.max(r.still.sky.worst, 1) && r.still.probes.over_1 <= r.still.sky.over_1 + 8, 'the light flickers')
  assert.deepEqual(errors, [])
} finally { await browser.close() }
