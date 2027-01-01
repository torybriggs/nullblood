#!/usr/bin/env node
// The cost of the effects. The GPU must be alone. Build the game first.
//   tools/gpu node games/labparticles/measure.mjs fight [--quality 2] [--size 2560x1440] [--dist DIR]
//       GPU milliseconds of the act with all effects, with and without them in turns, over the same 200 ticks.
//   tools/gpu node games/labparticles/measure.mjs trails [--quality 2] [--size 2560x1440] [--dist DIR]
//       The same for 500 stars with a trail of 8 bends.
//   tools/gpu node games/labparticles/measure.mjs cost [--quality 2] [--size 2560x1440] [--dist DIR]
//       The same for `labshelter`: no effect, all effects in dry air, and with rain and with snow.
//   tools/gpu node games/labparticles/measure.mjs first [--quality 2] [--dist DIR]
//       Late frames in WebKit when each effect shows for the first time, with an empty shader cache. A visit without effects shows what is not from them.
import { join, resolve } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { openGame, UNLIMITED } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'
import { servePages } from '../../tools/lib/pages.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'
import { sizeOf } from '../../tools/harness/script.mjs'

const { values: o, positionals: [what] } = args(import.meta.url, {
  allowPositionals: true, options: { quality: { type: 'string', default: '2' }, size: { type: 'string', default: '2560x1440' }, dist: { type: 'string', default: join(root, 'dist') } },
})

/** Runs in the page: the GPU time of each picture of one round, and the time of the processor for it. */
async function round(knobs) {
  nullblood.reset(3)
  for (const [k, v] of Object.entries(knobs)) nullblood.tune(k, v)
  nullblood.step(1)
  const gpu = [], cpu = []
  let last
  for (let t = 0; t < 230; t++) {
    nullblood.step(1)
    const from = performance.now()
    nullblood.draw()
    if (t >= 30) cpu.push(performance.now() - from)
    await nullblood.idle()
    const { gpuMs } = nullblood.perf()
    if (gpuMs !== last && gpuMs?.total && t >= 30) gpu.push({ ...gpuMs })
    last = gpuMs
  }
  return { gpu, cpu }
}

const at = (list, part) => list.toSorted((a, b) => a - b)[Math.floor((list.length - 1) * part)]
const spread = (list) => ({ p50: +at(list, 0.5).toFixed(2), p95: +at(list, 0.95).toFixed(2), max: +at(list, 1).toFixed(2) })

/** Each of `cases` has its name and its knobs, and the first one has no effects. They take turns, 3 times each, so a slow change of the computer
 *  touches all. The `added` time is for each tick: the middle of its 3 pictures, less the middle of the same tick with no effects. */
async function costs(game, cases) {
  const { page, browser, errors } = await openGame(game, { size: sizeOf(o.size), dist: resolve(o.dist), query: `paused&quality=${o.quality}&readback=1`, flags: UNLIMITED })
  try {
    const names = Object.keys(cases), runs = names.map(() => [])
    for (let i = 0; i < 3; i++) for (const [n, name] of names.entries()) runs[n].push(await page.evaluate(round, cases[name]))
    if (runs.flat().some((r) => r.gpu.length !== 200)) throw Error('a picture has no GPU time')
    const ticks = (n) => Array.from({ length: 200 }, (_, t) => at(runs[n].map((r) => r.gpu[t].total), 0.5))
    const none = ticks(0)
    console.log('GPU ms of each run')
    console.table(names.flatMap((name, n) => runs[n].map((r) => ({ effects: name, ...spread(r.gpu.map((g) => g.total)), 'cpu p50': +at(r.cpu, 0.5).toFixed(2) }))))
    console.log('GPU ms added')
    console.table(names.slice(1).map((name, n) => ({ effects: name, ...spread(ticks(n + 1).map((ms, t) => ms - none[t])) })))
    for (const [n, name] of names.entries()) if (n) {
      const most = ticks(n).map((ms, t) => [ms - none[t], t]).sort((a, b) => b[0] - a[0]).slice(0, 5)
      const added = (t, key) => at(runs[n].map((r) => r.gpu[t][key] ?? 0), 0.5) - at(runs[0].map((r) => r.gpu[t][key] ?? 0), 0.5)
      console.log(`The ticks with the most, ${name}: ${most.map(([ms, t]) => `${t + 31} ${ms.toFixed(2)} (over ${added(t, 'over').toFixed(2)}, scene ${added(t, 'scene').toFixed(2)})`).join(', ')}`)
    }
    const passes = (n) => { const all = runs[n].flatMap((r) => r.gpu); return (key) => at(all.map((g) => g[key] ?? 0), 0.5) }
    console.log('GPU ms of each pass, the median')
    console.table(Object.fromEntries(Object.keys(runs.at(-1)[0].gpu[0]).map((key) => [key, Object.fromEntries(names.map((name, n) => [name, +passes(n)(key).toFixed(3)]))])))
    console.log(JSON.stringify(await page.evaluate(() => [nullblood.perf().sceneWidth, nullblood.perf().sceneHeight])))
    if (errors.length) throw Error(errors[0])
  } finally { await browser.close() }
}

/** Runs in the page before the game: a new text for each shader, so the browser has none of them. */
function renew(change) {
  const shader = GPUDevice.prototype.createShaderModule
  GPUDevice.prototype.createShaderModule = function (d) {
    return shader.call(this, { ...d, code: d.code.replace(/\b\d+\.\d+\b(?!e)/g, (x) => (Number(x) ? (Number(x) * change).toFixed(9) : x)) })
  }
}

const NAMES = ['Smoke', 'Camp fire', 'Blast', 'Sparks', 'Fireworks', 'Bullets', 'Swarm', 'Splash']
/** Real frames: 1.7 s for each act, and then the next one. */
const PLAY = (fx) => `
  while (!window.nullblood?.settled) await new Promise((r) => setTimeout(r, 5))
  await nullblood.settled
  nullblood.tune('fx', ${fx})
  const late = [], press = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'ArrowRight', key: 'ArrowRight', bubbles: true }))
  let last = await new Promise(requestAnimationFrame), n = 0
  for (let act = 0; act < 8; act++) {
    if (act) { press('keydown'); setTimeout(() => press('keyup'), 60) }
    const from = last
    while (last - from < 1700) {
      const now = await new Promise(requestAnimationFrame)
      if (now - last > 25) late.push([act, Math.round(now - from), Math.round(now - last)])
      last = now
      n++
    }
  }
  return { n, late, errors: nullblood.errors }`

async function first() {
  for (const fx of [0, 1, 1]) {
    const change = 1 + Math.random() * 1e-4
    const pages = await servePages((path) => join(resolve(o.dist), path), `(${renew})(${change})`, `(${renew})(${change})`)
    try {
      await withSafari(async ({ open, run, size }) => {
        await size(951, 537)
        await open(`${pages.base}/labparticles/index.html?seed=3&scale=2&quality=${o.quality}`)
        const { n, late, errors } = await run(PLAY(fx))
        console.log(`${fx ? 'with' : 'without'} effects: ${n} frames. Later than 25 ms: ${late.map(([act, at, ms]) => `${NAMES[act]} at ${at} ms: ${ms} ms`).join(', ') || 'none'}`)
        if (errors.length) throw Error(errors.join('\n'))
      }, 45, { sound: true })
    } finally { pages.close() }
  }
}

if (what === 'fight') await costs('labparticles', { no: { effect: 9, words: 0, fx: 0 }, yes: { effect: 9, words: 0, fx: 1 } })
else if (what === 'trails') await costs('labparticles', { no: { effect: 10, words: 0, fx: 0 }, yes: { effect: 10, words: 0, fx: 1 } })
else if (what === 'cost') await costs('labshelter', { no: { weather: 4, fx: 0 }, dry: { weather: 4, fx: 1 }, rain: { weather: 1, fx: 1 }, snow: { weather: 2, fx: 1 } })
else if (what === 'first') await first()
else { console.error('Usage: tools/gpu node games/labparticles/measure.mjs fight | trails | cost | first'); process.exitCode = 2 }
