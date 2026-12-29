#!/usr/bin/env node
// Frame cost of a built game by the rules in docs/targets.md. Run it under tools/gpu.
// tools/gpu bench/r2d/run.mjs <game> [--keys KeyB@5-7] [--ticks 60] [--device desktop] [--size 1280x720] [--quality 0-3] [--shot file.png]
// It prints one JSON line. `cpuMs` = one tick, the draw code and the submit. `serialMs` = the same
// and the end of the GPU work, with no overlap. `gpuMs` is the median of the pass times.
import { writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { openGame, parseKeys } from '../../tools/lib/browser.mjs'

const { values: o, positionals: [game] } = parseArgs({
  allowPositionals: true,
  options: {
    keys: { type: 'string', default: '' }, ticks: { type: 'string', default: '60' }, device: { type: 'string', default: 'desktop' },
    size: { type: 'string' }, quality: { type: 'string', default: '2' }, shot: { type: 'string' },
  },
})
const { browser, page } = await openGame(game, {
  device: o.device, size: o.size?.split('x').map(Number), query: `paused&quality=${o.quality}`,
  flags: ['--disable-frame-rate-limit', '--disable-gpu-vsync'],
})
try {
  let tick = 0
  for (const key of parseKeys(o.keys)) {
    await page.evaluate((n) => nullblood.step(n), key.at - tick)
    tick = key.at
    await page.keyboard[key.down ? 'down' : 'up'](key.code)
  }
  await page.evaluate((n) => nullblood.step(n), Number(o.ticks) - tick)
  const result = await page.evaluate(async () => {
    const stats = (xs) => {
      const s = [...xs].sort((a, b) => a - b), at = (p) => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3)
      return { p50: at(0.5), p99: at(0.99), n: s.length }
    }
    // The page keeps its queue private, so a hook on `submit` takes it.
    let queue
    const submit = GPUQueue.prototype.submit
    GPUQueue.prototype.submit = function (...a) { queue = this; return submit.apply(this, a) }
    // The part of `cpuMs` that is the copy to the GPU process.
    let copy = 0
    const write = GPUQueue.prototype.writeBuffer
    GPUQueue.prototype.writeBuffer = function (...a) { const t = performance.now(); write.apply(this, a); copy += performance.now() - t }
    const upload = [], sim = [], cpu = [], serial = [], passes = {}
    const frame = () => {
      const a = performance.now()
      nullblood.step(1)
      const b = performance.now()
      nullblood.draw()
      return [a, b, performance.now()]
    }
    const loop = async (frames, ms, body) => {
      const start = performance.now()
      for (let i = 0; i < frames && (performance.now() - start < ms || i < 20); i++) await body()
    }
    const raf = () => new Promise(requestAnimationFrame)
    await loop(120, 3000, async () => { await raf(); frame() })
    await loop(600, 6000, async () => { await raf(); copy = 0; const [a, b, c] = frame(); upload.push(copy); sim.push(b - a); cpu.push(c - a) })
    await queue.onSubmittedWorkDone()
    await loop(300, 4000, async () => {
      const [a] = frame()
      await queue.onSubmittedWorkDone()
      serial.push(performance.now() - a)
      for (const [k, v] of Object.entries(nullblood.perf().gpuMs)) (passes[k] ??= []).push(v)
    })
    return {
      env: nullblood.env, simMs: stats(sim), cpuMs: stats(cpu), uploadMs: stats(upload), serialMs: stats(serial),
      gpuMs: Object.fromEntries(Object.entries(passes).map(([k, v]) => [k, stats(v).p50])),
      wasmMb: +(nullblood.perf().memory / 1048576).toFixed(1), errors: nullblood.errors, state: nullblood.state(),
    }
  })
  if (o.shot) {
    const image = await page.evaluate(() => nullblood.capture())
    await writeFile(o.shot, Buffer.from(image.split(',')[1], 'base64'))
  }
  const { tune, ...state } = result.state
  console.log(JSON.stringify({ game, device: o.device, size: o.size, quality: Number(o.quality), ...result, state }))
  if (result.errors.length) process.exitCode = 1
} finally { await browser.close() }
