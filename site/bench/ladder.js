// Finds how many GPU particles a device can move and draw in one 60 Hz frame. `fx.wasm` is the particle code of the
// engine (bench/kernels/fx). It draws to its own 1920x1080 HDR texture, so the size of the screen has no effect.
import { createCalibration } from './calibration.js'
import { inWorker, percentiles, round } from './game.js'

const COUNTS = [50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000]
const WARM = 20
const BUDGET = 16.7

/**
 * First one frame at a time: `serialMs` is from the start of the frame to the end of the GPU work. The GPU never rests.
 * Then one frame for each frame of the display, as a game does. If the same work now needs more GPU time, and the
 * calibration too, the clock of the GPU is lower.
 */
export async function particles() {
  const { createDecoder } = await import('/spin/gpu.js')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) ?? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  const names = ['maxStorageBufferBindingSize', 'maxBufferSize']
  const device = await adapter.requestDevice({
    requiredFeatures: ['timestamp-query'].filter((f) => adapter.features.has(f)),
    requiredLimits: Object.fromEntries(names.map((n) => [n, adapter.limits[n]])),
  })
  const errors = []
  device.onuncapturederror = (e) => errors.push(e.error.message)
  try {
    const host = createDecoder(device, null, (e) => errors.push(e), () => {}, { timing: true, mark() {} })
    const calibration = createCalibration(device)
    const bytes = await (await fetch('fx.wasm')).arrayBuffer()
    let memory
    const { instance: { exports: e } } = await WebAssembly.instantiate(bytes, {
      env: { fx_submit: (at, n, staging) => host.run(memory.buffer, at >>> 0, n, staging >>> 0) },
    })
    memory = e.memory
    e.__wasm_call_ctors?.()

    /** Runs `frames` frames. `next` waits after each one. */
    async function run(id, frames, next) {
      const wall = [], gpu = []
      if (calibration) calibration.times.length = 0
      for (let i = 0; i < frames + WARM && !errors.length; i++) {
        const before = host.times().gpuMs
        const from = performance.now()
        e.fx_draw(id)
        await next()
        const took = performance.now() - from
        const { gpuMs } = host.times()
        if (i >= WARM) {
          wall.push(took)
          if (gpuMs !== before && gpuMs?.total) gpu.push(gpuMs.total)
        } else if (calibration) calibration.times.length = 0
        if (i % 6 === 5) { calibration?.run(); if (next === finished) await finished() }
      }
      return { wall: percentiles(wall), gpuMs: percentiles(gpu), calibrationMs: calibration && percentiles(calibration.times) }
    }
    const finished = () => device.queue.onSubmittedWorkDone()
    const display = () => new Promise((resolve) => requestAnimationFrame(resolve))

    const steps = []
    let stopped
    for (const n of COUNTS) {
      host.reset()
      let id
      try { id = e.fx_draw_open(n, 0, 0) } catch (error) { stopped = `${n}: ${error.message}`; break }
      const { wall: serialMs, ...serial } = await run(id, 90, finished)
      const paced = await run(id, 60, display)
      if (errors.length) break
      steps.push({ n, serialMs, ...serial, paced: { gpuMs: paced.gpuMs, calibrationMs: paced.calibrationMs } })
      if (serialMs.p50 > BUDGET * 1.5) break
    }
    const passed = steps.filter((s) => s.serialMs.p99 <= BUDGET)
    return { errors: steps.length ? errors : [...errors, stopped ?? 'no result'], data: { limit: passed.at(-1)?.n ?? 0, largest: steps.at(-1)?.n, stopped, steps, target: [1920, 1080] } }
  } finally { device.destroy() }
}

/** The CPU kernels run in a worker, so that the page stays alive. */
export async function kernels() {
  const from = performance.now()
  const { text } = await inWorker('kernels.js')
  const [head, ...rows] = text.split('\n').map((line) => line.trim().split(/\s+/))
  const modes = head.slice(1)
  const nsPerItem = Object.fromEntries(rows.map(([name, ...cells]) => [name, Object.fromEntries(modes.map((m, i) => [m, Number(cells[i]) || null]))]))
  return { data: { nsPerItem, seconds: round((performance.now() - from) / 1000) } }
}

/** A shader with new numbers, so that no cache has it. */
function newShader() {
  const lines = Array.from({ length: 24 }, (_, i) =>
    `c = fract(c * ${(1 + Math.random()).toFixed(6)} + sin(c.${'yzwx'[i % 4]}${'wxyz'[i % 4]}${'xyzw'[i % 4]}${'zwxy'[i % 4]} * ${(Math.random() * 3).toFixed(6)})); if (c.x > ${Math.random().toFixed(6)}) { c += textureLoad(t, vec2i(c.xy * 4.0), 0) * ${Math.random().toFixed(6)}; }`)
  return `@group(0) @binding(0) var t: texture_2d<f32>;
    @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1) * 4.0 - 1.0, f32(i >> 1) * 4.0 - 1.0, 0.0, 1.0); }
    @fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f { var c = p * 0.01;\n${lines.join('\n')}\nreturn c; }`
}

/** Does the browser compile pipelines at the same time? Each part runs two times, in turns, to show the noise. */
export async function compiler() {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) ?? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  const device = await adapter.requestDevice()
  const COUNT = 8
  const make = () => {
    const module = device.createShaderModule({ code: newShader() })
    return device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: 'rgba8unorm' }] } })
  }
  const time = async (work) => { const from = performance.now(); await work(); return round(performance.now() - from) }
  try {
    await make() // The first one also starts the compiler.
    const inTurn = [], together = []
    for (let i = 0; i < 2; i++) {
      inTurn.push(await time(async () => { for (let k = 0; k < COUNT; k++) await make() }))
      together.push(await time(() => Promise.all(Array.from({ length: COUNT }, make))))
    }
    return { data: { count: COUNT, inTurnMs: inTurn, togetherMs: together, gain: round(Math.min(...inTurn) / Math.min(...together)) } }
  } finally { device.destroy() }
}
