#!/usr/bin/env node
// What each effect of the gallery costs, in WebKit with the GPU alone: tools/gpu games/labtincture/times.mjs [low|medium|high|ultra] [number...]   Build the game first.
// `more`: ms more for one picture of 2560 x 1440 at medium quality, if you name no other, with the effect and without it in turns, and the middle half of these differences.
// `first`: ms of the slowest one of the first 20 pictures after the effect starts for the first time, each with its tick, until the GPU is ready.
// The shaders are new to the browser each time, because small numbers in them change a little, so the first use has no stored shader.
import { join } from 'node:path'
import { root } from '../../tools/lib/files.mjs'
import { servePages } from '../../tools/lib/pages.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'

const NAMES = ['shock', 'heat', 'water', 'speed', 'pixels', 'colors', 'halftone', 'tube', 'glitch', 'damage', 'hit', 'own', 'struck', 'rim', 'frost', 'wet', 'snow', 'stone', 'hologram', 'shield', 'burn', 'fade']
const ROUND = { shock: 150, hit: 90 }, STRONG = { shock: 33, glitch: 58, damage: 56, hit: 25, struck: 25 }
if (!process.env.ICHOR_GPU_PID) { console.error('Put tools/gpu before it: a time needs the GPU alone.'); process.exit(2) }
const words = process.argv.slice(2), quality = words.find((w) => /^[a-z]+$/.test(w)) ?? 'medium'
const numbers = words.filter((w) => w !== quality).map(Number)
const list = numbers.length ? numbers : NAMES.slice(0, 12).map((_, i) => i + 1)
const change = 1 + Math.random() * 1e-4

const pages = await servePages((path) => join(root, 'dist', path))
try {
  await withSafari(async (page) => {
    await page.size(1280, 720)
    await page.open(`${pages.base}/labtincture/?paused&pace=0&seed=1&quality=${quality}&scale=2`)
    await page.run(`
      const make = GPUDevice.prototype.createShaderModule
      GPUDevice.prototype.createShaderModule = function (d) { return make.call(this, { ...d, code: d.code.replace(/\\b\\d+\\.\\d+\\b(?!e)/g, (x) => (Number(x) ? (Number(x) * ${change}).toFixed(9) : x)) }) }
      while (!window.ready) await new Promise((r) => setTimeout(r, 20))
      await ready; await nullblood.settled
      nullblood.tune('words', 0); nullblood.tune('off', 1); nullblood.tune('effect', 6); nullblood.step(1)
      for (let i = 0; i < 20; i++) { nullblood.draw(); await nullblood.idle(); await nullblood.settled }`)
    console.log(`${quality}, canvas ${await page.run('const c = document.querySelector("canvas"); return c.width + " x " + c.height')}`)
    const first = {}
    for (const n of list) {
      first[n] = await page.run(`
        nullblood.tune('effect', ${n}); nullblood.tune('off', 0); let worst = 0
        for (let i = 0; i < 20; i++) { nullblood.step(3); const from = performance.now(); nullblood.draw(); await nullblood.idle(); worst = Math.max(worst, performance.now() - from) }
        return worst`)
    }
    for (const n of list) {
      const name = NAMES[n - 1], round = ROUND[name] ?? 240
      const { more, without } = await page.run(`
        nullblood.reset(1); nullblood.tune('effect', ${n}); nullblood.tune('words', 0); nullblood.step(${STRONG[name] ?? 110})
        const time = async (off) => {
          nullblood.tune('off', off); nullblood.step(${round})
          nullblood.draw(); await nullblood.idle()
          const from = performance.now(); for (let k = 0; k < 8; k++) nullblood.draw(); await nullblood.idle(); return (performance.now() - from) / 8
        }
        const more = [], without = []
        for (let i = 0; i < 27; i++) { const a = await time(i % 2), b = await time(1 - i % 2); if (i < 3) continue; more.push(i % 2 ? b - a : a - b); without.push(i % 2 ? a : b) }
        const sort = (l) => l.sort((a, b) => a - b); return { more: sort(more), without: sort(without) }`)
      const at = (l, part) => l[Math.floor(l.length * part)].toFixed(3)
      console.log(`${name.padEnd(9)} more ${at(more, 0.5)} (${at(more, 0.25)} to ${at(more, 0.75)})   without ${at(without, 0.5)}   first ${first[n].toFixed(1)}`)
    }
  }, 110)
} finally { pages.close?.() }
