#!/usr/bin/env node
// One sheet for each effect of the gallery, always at the same ticks: node games/labparticles/sheets.mjs FOLDER [--only fire,blast] [--device phone] [--quality 1] [--calm] [--dist DIR]
// Build the game first: tools/build labparticles. The last two pictures of each sheet are the same moment from a third of the distance.
// The same code gives the same pictures on one device, so two folders show what a change did.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { root } from '../../tools/lib/files.mjs'
import { openGame } from '../../tools/lib/browser.mjs'
import { underGPU } from '../../tools/harness/run.mjs'

/** The knob `effect`, the ticks of the far pictures, and of the near ones. */
const SHEETS = {
  smoke: [1, [60, 90, 120, 150, 180, 240, 300, 360, 420, 480], [300, 480]],
  fire: [2, [60, 66, 72, 78, 84, 90, 96, 102, 150, 210], [84, 150]],
  blast: [3, [11, 13, 16, 20, 26, 34, 46, 64, 100, 160], [16, 46]],
  sparks: [4, [11, 13, 16, 20, 26, 34, 44, 60, 76, 100], [16, 34]],
  fireworks: [5, [30, 60, 71, 74, 80, 90, 104, 122, 145, 175], [80, 104]],
  bullets: [6, [11, 13, 16, 22, 28, 38, 52, 62, 80, 110], [13, 28]],
  swarm: [7, [60, 80, 100, 120, 140, 160, 180, 200, 220, 240], [100, 180]],
  splash: [8, [11, 14, 18, 23, 29, 36, 45, 56, 72, 95], [18, 36]],
  trails: [10, [11, 14, 18, 24, 32, 42, 54, 68, 84, 104], [24, 54]],
}
const SEED = 3, WARM = 12 // TAA needs the pictures before a near one.

const { values: o, positionals: [to] } = args(import.meta.url, {
  allowPositionals: true,
  options: { only: { type: 'string', default: Object.keys(SHEETS).join() }, device: { type: 'string', default: 'desktop' }, quality: { type: 'string', default: '2' }, calm: { type: 'boolean', default: false }, dist: { type: 'string', default: join(root, 'dist') } },
})
if (!to) { console.error('Usage: node games/labparticles/sheets.mjs FOLDER'); process.exit(2) }
await underGPU([], true)

/** Runs in the page: the pictures of one effect in one PNG, 4 in a row. A tall screen has 6. */
async function sheet({ name, effect, far, near, seed, warm, saved }) {
  const canvas = document.querySelector('canvas')
  nullblood.reset(seed, { saved })
  nullblood.tune('effect', effect)
  nullblood.tune('words', 0)
  const pictures = new Map()
  const take = async (key) => { const i = new Image(); i.src = await nullblood.capture(); await i.decode(); pictures.set(key, i) }
  const ticks = [...new Set([...far, ...near])].sort((a, b) => a - b)
  nullblood.draw()
  for (let t = 1; t <= ticks.at(-1); t++) {
    nullblood.step(1)
    nullblood.draw()
    if (far.includes(t)) await take(`tick ${t}`)
    if (near.includes(t)) {
      nullblood.tune('near', 1)
      nullblood.step(0)
      for (let k = 0; k < warm; k++) nullblood.draw()
      await take(`tick ${t}, near`)
      nullblood.tune('near', 0)
      nullblood.step(0)
      for (let k = 0; k < warm; k++) nullblood.draw()
    }
    if (t % 60 === 0) await nullblood.idle()
  }
  const list = [...far.map((t) => `tick ${t}`), ...near.map((t) => `tick ${t}, near`)]
  const tall = canvas.height > canvas.width, columns = tall ? 6 : 4, w = tall ? 320 : 640, h = Math.round(w * canvas.height / canvas.width), bar = 24
  const out = Object.assign(document.createElement('canvas'), { width: columns * w, height: Math.ceil(list.length / columns) * (h + bar) })
  const c = out.getContext('2d')
  c.fillStyle = '#101418'
  c.fillRect(0, 0, out.width, out.height)
  c.font = 'bold 15px sans-serif'
  list.forEach((key, i) => {
    const [x, y] = [i % columns * w, Math.floor(i / columns) * (h + bar)]
    c.fillStyle = '#dfe6ea'
    c.fillText(`${name}, ${key}`, x + 8, y + 17)
    c.drawImage(pictures.get(key), x, y + bar, w, h)
  })
  return out.toDataURL('image/png')
}

mkdirSync(to, { recursive: true })
const start = performance.now()
const { browser, page, errors } = await openGame('labparticles', { device: o.device, dist: resolve(o.dist), query: `paused&quality=${o.quality}` })
try {
  for (const name of o.only.split(',')) {
    if (!SHEETS[name]) throw Error(`no sheet has the name ${name}: ${Object.keys(SHEETS).join(', ')}`)
    const [effect, far, near] = SHEETS[name]
    const url = await page.evaluate(sheet, { name, effect, far, near, seed: SEED, warm: WARM, saved: o.calm ? 'settings.calm=1\n' : '' })
    writeFileSync(join(to, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'))
  }
  errors.push(...await page.evaluate(() => nullblood.errors))
} finally { await browser.close() }
console.log(`${resolve(to)}: ${((performance.now() - start) / 1000).toFixed(0)} s`)
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exitCode = 1 }
