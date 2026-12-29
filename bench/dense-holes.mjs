// Compares each frame with and without occlusion. A different pixel is a hole. The exit code is then 1.
// Set `smooth=0`: the smoothing over time keeps old frames, and these are different in the two runs.
// A hole lives for one frame. Test the test: `keep = false` in `late` of dense.blood must fail here.
// tools/gpu --share node bench/dense-holes.mjs <game> <frames> [knob=1,...] [first tick]     Run tools/build <game> first.
import { writeFile } from 'node:fs/promises'
import { openGame } from '../tools/lib/browser.mjs'
const [game, frames, knobs = '', first = '1'] = process.argv.slice(2)
const { browser, page, errors } = await openGame(game, { device: 'laptop', query: 'paused&quality=2' })
try {
  const run = (occlusion) => page.evaluate(async ([frames, first, knobs, occlusion]) => {
    const app = window.nullblood
    app.reset()
    for (const pair of knobs.split(',').filter(Boolean)) { const [n, v] = pair.split('='); app.tune(n, Number(v)) }
    app.tune('occlusion', occlusion)
    app.step(first)
    const kept = [], bad = []
    for (let i = 0; i < frames; i++) {
      app.step(1) // `capture` draws. A second draw of the same tick would repair a hole.
      const url = await app.capture()
      const image = new Image(); image.src = url; await image.decode()
      const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
      c.drawImage(image, 0, 0)
      const pixels = c.getImageData(0, 0, image.width, image.height).data
      if (occlusion) { kept.push(pixels); continue }
      const other = window.kept[i]
      let count = 0, most = 0, at = 0
      for (let k = 0; k < pixels.length; k++) { const d = Math.abs(pixels[k] - other[k]); if (d > 6) count++; if (d > most) { most = d; at = k - k % 4 } }
      bad.push([i, count, most, `at ${at / 4 % image.width},${Math.floor(at / 4 / image.width)}: ${other.slice(at, at + 3)} and ${pixels.slice(at, at + 3)}`])
    }
    if (occlusion) window.kept = kept
    return bad
  }, [Number(frames), Number(first), knobs, occlusion])
  await run(1)
  const result = await run(0)
  const wrong = result.filter(([, n]) => n > 0)
  console.log(`${game} ${knobs}: ${result.length} frames, ${wrong.length} different`, JSON.stringify(wrong.slice(0, 12)), 'largest', JSON.stringify(result.reduce((a, b) => (b[2] > a[2] ? b : a))))
  if (wrong.length || errors.length) process.exitCode = 1
} finally { await browser.close() }
