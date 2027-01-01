// Compare the picture of a play with the stored one: golden.mjs GAME PLAY FILE TICK. Ignore small color and edge differences between GPUs.
// TICK `82+240x12` is a sheet: 12 small pictures, the first at tick 82 and then one each 240 ticks. Each one is compared alone.
import { existsSync, readFileSync } from 'node:fs'
import { openGame } from '../lib/browser.mjs'
import { advance, save, segments, underGPU } from './run.mjs'
import { plan } from './replay.mjs'

const WIDE = 384 // Pixels of one picture of a sheet.
const DRAWN = 16 // Before a picture of a sheet: the smoothing over time needs them.

await underGPU([], true)
const [game, play, file, when] = process.argv.slice(2)
const { events, info } = plan(game, { script: play })
const [, first, step, count] = /^(\d+)(?:\+(\d+)x(\d+))?$/.exec(when).map(Number)
const ticks = Array.from({ length: count || 1 }, (_, i) => first + i * (step || 0))
if (ticks.at(-1) > info.ticks) throw Error('golden tick is past the end of the script')
const { page, browser, errors } = await openGame(game, { device: info.device, query: 'paused&seed=' + info.seed })
try {
  let image
  if (!count) {
    await page.evaluate(advance, { start: 0, stop: first, events: events.filter(e => e[0] < first) })
    image = await page.evaluate(() => nullblood.capture())
  } else {
    await page.evaluate(([code, wide, count]) => {
      const go = Function(`return ${code}`)(), cols = Math.ceil(Math.sqrt(count))
      window.sheet = new OffscreenCanvas(0, 0)
      window.part = async (part, tile) => {
        go(part, tile === null ? { ...nullblood, draw: undefined } : nullblood)
        if (tile === null) return
        const img = new Image()
        img.src = await nullblood.capture()
        await img.decode()
        const high = Math.round(wide * img.height / img.width), ctx = sheet.getContext('2d')
        if (!tile) { sheet.width = wide * cols; sheet.height = high * Math.ceil(count / cols) }
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, tile % cols * wide, Math.floor(tile / cols) * high, wide, high)
      }
    }, [advance.toString(), WIDE, count])
    const stops = ticks.flatMap(t => [Math.max(t - DRAWN, 0), t])
    let n = 0
    for (const part of segments(events.filter(e => e[0] < ticks.at(-1)), stops)) await page.evaluate(([part, tile]) => window.part(part, tile), [part, n++ % 2 ? (n >> 1) - 1 : null])
    image = await page.evaluate(async () => {
      const reader = new FileReader(), done = new Promise(r => { reader.onload = r })
      reader.readAsDataURL(await sheet.convertToBlob())
      await done
      return reader.result
    })
  }
  const actual = '.build/' + file
  const keep = () => save(actual, Buffer.from(image.split(',')[1], 'base64'))
  if (!existsSync(file)) { keep(); throw Error(`there is no ${file} yet. Look at ${actual}, and copy it there if it is right`) }
  const result = await page.evaluate(async ([urls, ticks]) => {
    const [ref, got] = await Promise.all(urls.map(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, img.width, img.height)
    }))
    if (ref.width !== got.width || ref.height !== got.height) return [{ fail: true, reason: 'size changed' }]
    // A small picture of a sheet has no fine noise, and much of it is empty. So its limit is lower.
    const most = ticks.length > 1 ? 0.2 : 0.5
    const cols = Math.ceil(Math.sqrt(ticks.length)), wide = ref.width / cols, high = ref.height / Math.ceil(ticks.length / cols)
    return ticks.map((tick, t) => {
      let large = 0, sum = 0
      const left = t % cols * wide, top = Math.floor(t / cols) * high
      for (let y = top; y < top + high; y++) for (let x = left; x < left + wide; x++) {
        let peak = 0
        for (let c = 0; c < 4; c++) {
          const i = (y * ref.width + x) * 4 + c, error = Math.abs(ref.data[i] - got.data[i])
          sum += error
          peak = Math.max(peak, error)
        }
        if (peak > 16) large++
      }
      const mean = sum / (wide * high * 4), fraction = large / (wide * high)
      return { fail: mean > most || fraction > 0.001, mean, reason: `tick ${tick}: mean ${mean.toFixed(3)}, >16 on ${(100 * fraction).toFixed(3)}%` }
    })
  }, [['data:image/png;base64,' + readFileSync(file).toString('base64'), image], ticks])
  errors.push(...await page.evaluate(() => nullblood.errors))
  const bad = result.filter(r => r.fail)
  if (bad.length || errors.length) {
    keep()
    throw Error(`${errors.join(' ')} ${bad.map(r => r.reason).join('; ')}, actual ${actual}`)
  }
  console.log(result.sort((a, b) => b.mean - a.mean)[0].reason)
} finally { await browser.close() }
