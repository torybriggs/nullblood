// Large paintings that load while `labpaint` runs: what the player feels, and how long a painting and its shader need. `nullblood.gfx.Paintings`.
import { measure, openGame, percentiles, round } from './game.js'

/** `seed` 2 keeps rgba8 also on a device with BC. `large` 1 gives each painting 4620 x 2600 texels in place of 2048 x 1152. */
export const PAINTINGS = {
  packed: { text: 'packed', seed: 1, large: 0 }, 'packed-large': { text: 'packed, very large', seed: 1, large: 1 }, 'plain-large': { text: 'not packed, very large', seed: 2, large: 1 },
}
const mb = (bytes) => Math.round(bytes / 2 ** 20 * 10) / 10

/**
 * `start` is a cold start: the time until the first two paintings are there, how long their shader compiled, and the longest time in which the
 * game stood still. `quiet` is the same scene with no load. `readyMs` is the time from the call until all levels are there, for each load.
 */
export async function paint(variant, seconds) {
  const { seed, large } = PAINTINGS[variant], lines = []
  const start = { compileMs: undefined, stillMs: 0 }
  let running = true
  const session = await openGame('labpaint', `stats=0&seed=${seed}&pace=0&quality=medium&scale=${Math.min(devicePixelRatio, 2)}`, (win) => {
    const log = win.console.log.bind(win.console), { prototype } = win.GPUDevice, { createShaderModule, createComputePipelineAsync } = prototype
    win.console.log = (text) => { if (/both paintings|painting is on its way|has a new painting/.test(text)) lines.push({ text, at: win.performance.now() }); else log(text) }
    // The browser keeps a shader that it knows. So a constant in this one is a little different each time, and the start is cold.
    prototype.createShaderModule = function (desc) {
      return createShaderModule.call(this, desc.label === 'painting' ? { ...desc, code: desc.code.replaceAll('0.0031308', (0.0031308 + Math.random() * 1e-6).toFixed(10)) } : desc)
    }
    prototype.createComputePipelineAsync = async function (desc) {
      const from = win.performance.now(), pipeline = await createComputePipelineAsync.call(this, desc)
      if (desc.label === 'painting') start.compileMs = round(win.performance.now() - from)
      return pipeline
    }
    let last, since
    win.requestAnimationFrame(function look(now) {
      if (!running) return
      win.requestAnimationFrame(look)
      const ticks = win.nullblood?.perf?.().ticks
      if (!ticks) return
      if (ticks === last) start.stillMs = Math.max(start.stillMs, round(now - since)); else [last, since] = [ticks, now]
    })
  })
  try {
    const { nullblood, device } = session
    for (let i = 0; i < 100 && !lines.length; i++) await new Promise((resolve) => setTimeout(resolve, 50))
    running = false
    start.readyMs = lines[0] && round(lines[0].at)
    await new Promise((resolve) => setTimeout(resolve, 500))
    const quiet = await measure(session, 2, false)
    nullblood.tune('large', large)
    const first = lines.length
    nullblood.tune('again', 90)
    const loads = await measure(session, seconds, false)
    nullblood.tune('again', 0)
    const memory = session.memory(), readyMs = []
    lines.slice(first).forEach((line, i, all) => { if (/on its way/.test(line.text) && /has a new/.test(all[i + 1]?.text)) readyMs.push(round(all[i + 1].at - line.at)) })
    const part = ({ frameMs, cpuMs, droppedFrames, dropped }) => ({ frameMs, cpuMs, droppedFrames, dropped: dropped.slice(0, 12) })
    return {
      data: {
        packed: lines.some((l) => /packed true/.test(l.text)), bc: device.features.has('texture-compression-bc'), size: large ? '4620x2600' : '2048x1152', loads: readyMs.length, readyMs: percentiles(readyMs), start,
        quiet: part(quiet), load: part(loads), gpuMb: mb(memory.gpu), gpuPeakMb: mb(memory.peak), width: loads.width, height: loads.height,
      },
      errors: [...nullblood.errors, ...readyMs.length ? [] : ['no painting was ready']],
    }
  } finally { await session.close() }
}
