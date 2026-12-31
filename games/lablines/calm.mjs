// How calm the hidden line is under leaves that move: node games/lablines/calm.mjs [OUT.png] [quality=1] [frames=40] [knob=value ...]
// The line is the difference of two pictures of one moment, with the line and without it, so this is for quality 0 and 1 (no TAA). It counts the pieces
// of the line, and the pixels that become line or are line no more, as a part of all its pixels. 0 is a still line.
// OUT.png shows four frames after each other, one row with the leaves as they are and one row with `set_cover`.
import { writeFile } from 'node:fs/promises'
import { underGPU } from '../../tools/harness/run.mjs'
const words = process.argv.slice(2), out = words.find((x) => !x.includes('='))
const { quality, frames, ...knobs } = { quality: 1, frames: 40, ...Object.fromEntries(words.filter((x) => x.includes('=')).map((x) => x.split('='))) }
await underGPU([], true)
const { openGame } = await import('../../tools/lib/browser.mjs')
const { browser, page, errors } = await openGame('lablines', { size: [720, 440], scale: 2, query: `paused&quality=${quality}` })
try {
  const { png, rows } = await page.evaluate(async ({ frames, knobs }) => {
    const app = window.nullblood, source = document.querySelector('canvas'), { width, height } = source
    for (const [n, v] of Object.entries({ view: 10, ...knobs })) app.tune(n, Number(v))
    app.step(30)
    const [x, y, w, h] = [width * 0.3, height * 0.15, width * 0.4, height * 0.75].map(Math.round), small = new OffscreenCanvas(w, h), s = small.getContext('2d', { willReadFrequently: true }), read = () => { app.draw(); s.drawImage(source, x, y, w, h, 0, 0, w, h); return s.getImageData(0, 0, w, h).data }
    const sheet = new OffscreenCanvas(w * 2, h), g = sheet.getContext('2d'), rows = []
    const part = [w * 0.42, h * 0.22, w * 0.5, h * 0.5]
    for (const still of [1, 0]) for (const cover of [0, 1]) {
      app.tune('still', still); app.tune('cover', cover)
      for (let k = 0; k < 12; k++) { app.step(1); app.draw(); await app.idle() }
      let before, flips = 0, all = 0, pieces = 0
      for (let i = 0; i < frames; i++) {
        app.step(1)
        app.tune('hidden', 0); const none = read(); await app.idle()
        app.tune('hidden', 1); const line = read()
        if (still && i < 4) g.drawImage(small, ...part, i * w / 2, cover * h / 2, w / 2, h / 2)
        const now = new Uint8Array(w * h)
        for (let p = 0; p < now.length; p++) { const q = p * 4; now[p] = Math.abs(line[q] - none[q]) + Math.abs(line[q + 1] - none[q + 1]) + Math.abs(line[q + 2] - none[q + 2]) > 60 ? 1 : 0; all += now[p]; if (before && before[p] !== now[p]) flips++ }
        const seen = now.slice()
        for (let p = 0; p < seen.length; p++) if (seen[p]) {
          const list = [p]; let size = 0; seen[p] = 0
          while (list.length) { const c = list.pop(); size++; for (const d of [c - 1, c + 1, c - w, c + w, c - w - 1, c - w + 1, c + w - 1, c + w + 1]) if (seen[d]) { seen[d] = 0; list.push(d) } }
          if (size > 3) pieces++
        }
        before = now
        await app.idle()
      }
      rows.push(`${still ? 'the figure stands' : 'the figure walks '}, ${cover ? 'cover   ' : 'no cover'}: ${Math.round(all / frames)} pixels of line in ${(pieces / frames).toFixed(1)} pieces, ${(100 * flips / (frames - 1) / (all / frames)).toFixed(1)} % change in each frame`)
    }
    const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let t = ''; for (let i = 0; i < bytes.length; i += 32768) t += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return { png: btoa(t), rows }
  }, { frames: Number(frames), knobs })
  console.log(rows.join('\n'))
  if (out) await writeFile(out, Buffer.from(png, 'base64'))
  if (errors.length) { console.error(errors.slice(0, 5).join('\n')); process.exitCode = 1 }
} finally { await browser.close() }
