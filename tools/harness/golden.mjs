// Compare the decoded image. Ignore small color and edge differences between GPUs.
import { readFileSync } from 'node:fs'
import { openGame } from '../lib/browser.mjs'
import { advance, save, underGPU } from './run.mjs'
import { plan } from './replay.mjs'

await underGPU([], true)
const [game, play, file, tick] = process.argv.slice(2)
const { events, info } = plan(game, { script: play })
const stop = Number(tick)
if (stop > info.ticks) throw Error('golden tick is past the end of the script')
const { page, browser, errors } = await openGame(game, { device: info.device, query: 'paused&seed=' + info.seed })
try {
  await page.evaluate(advance, { start: 0, stop, events: events.filter(e => e[0] < stop) })
  const image = await page.evaluate(() => nullblood.capture())
  const result = await page.evaluate(async urls => {
    const [ref, got] = await Promise.all(urls.map(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, img.width, img.height)
    }))
    if (ref.width !== got.width || ref.height !== got.height) return { fail: true, reason: 'size changed' }
    let large = 0, sum = 0
    for (let i = 0; i < ref.data.length; i += 4) {
      let peak = 0
      for (let c = 0; c < 4; c++) {
        const error = Math.abs(ref.data[i + c] - got.data[i + c])
        sum += error
        peak = Math.max(peak, error)
      }
      if (peak > 16) large++
    }
    const mean = sum / ref.data.length, fraction = large / (ref.width * ref.height)
    return { fail: mean > 0.5 || fraction > 0.001, reason: `mean ${mean.toFixed(3)}, >16 on ${(100 * fraction).toFixed(3)}%` }
  }, ['data:image/png;base64,' + readFileSync(file).toString('base64'), image])
  errors.push(...await page.evaluate(() => nullblood.errors))
  if (result.fail || errors.length) {
    const actual = '.build/' + file
    save(actual, Buffer.from(image.split(',')[1], 'base64'))
    throw Error(`${errors.join(' ')} ${result.reason}, actual ${actual}`)
  }
  console.log(result.reason)
} finally { await browser.close() }
