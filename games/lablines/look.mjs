// One picture of each station: node games/lablines/look.mjs OUT.png [quality=1] [size=640x360] [dpr=2] [views=0,1,2] [crop=x,y,w,h;...] [zoom=3] [run=1] [knob=value ...]
// `run=1`: the world moves in each picture before the last one, as in play. It shows what TAA leaves behind a fast thing. Repeat a view for the next moments.
import { writeFile } from 'node:fs/promises'
import { underGPU } from '../../tools/harness/run.mjs'
const [out, ...rest] = process.argv.slice(2)
const o = { quality: 1, size: '640x360', dpr: 2, views: '0,1,2,3,4,5,6,7,8,9', ...Object.fromEntries(rest.map((x) => x.split('='))) }
await underGPU([], true)
const { openGame } = await import('../../tools/lib/browser.mjs')
const { quality, size, dpr, views, columns = 2, crop, zoom = 1, run = 0, ...knobs } = o
const { browser, page, errors } = await openGame('lablines', { size: size.split('x').map(Number), scale: Number(dpr), query: `paused&quality=${quality}` })
try {
  const png = await page.evaluate(async ({ views, knobs, columns, crop, zoom, run }) => {
    const app = window.nullblood, source = document.querySelector('canvas')
    for (const [n, v] of Object.entries(knobs)) app.tune(n, Number(v))
    app.step(30)
    // One part for all views, or one for each of them.
    const crops = crop?.split(';').map((c) => c.split(',').map(Number)) ?? [[0, 0, source.width, source.height]]
    const w = crops[0][2] * zoom, h = crops[0][3] * zoom
    const c = new OffscreenCanvas(w * columns, h * Math.ceil(views.length / columns)), g = c.getContext('2d')
    g.imageSmoothingEnabled = false
    for (const [i, view] of views.entries()) {
      app.tune('view', view); app.step(1)
      for (let k = 0; k < 10; k++) { if (run) app.step(1); app.draw(); await app.idle() }
      if (!run) await app.capture()
      app.draw() // The canvas keeps its picture only in the task that draws it.
      const [x, y, wide, high] = crops[i % crops.length]
      g.drawImage(source, x, y, wide, high, (i % columns) * w, Math.floor(i / columns) * h, w, h)
    }
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(s)
  }, { views: views.split(',').map(Number), knobs, columns: Number(columns), crop, zoom: Number(zoom), run: Number(run) })
  await writeFile(out, Buffer.from(png, 'base64'))
  if (errors.length) { console.error(errors.slice(0, 5).join('\n')); process.exitCode = 1 }
} finally { await browser.close() }
