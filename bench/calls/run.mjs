// Measures the Blood to JavaScript border in Chrome. Run: node bench/calls/run.mjs --build && tools/gpu node bench/calls/run.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { openGame } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'
import { bloodEnv } from '../../tools/lib/os.mjs'

// Build before the GPU lock: a build under it makes the other threads wait.
if (process.argv.includes('--build')) {
  mkdirSync(`${root}/dist/calls`, { recursive: true })
  execFileSync('blood', ['build', 'calls', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', 'dist/calls/game.wasm'],
    { cwd: root, stdio: 'inherit', env: bloodEnv() })
  process.exit()
}

const { browser, page, errors } = await openGame('spin') // For the host modules and the secure page.
const result = await page.evaluate(async () => {
  const { createDecoder } = await import('/spin/gpu.js')
  const adapter = await navigator.gpu.requestAdapter() ?? await navigator.gpu.requestAdapter()
  const device = await adapter.requestDevice()
  device.addEventListener('uncapturederror', (e) => console.error(e.error.message))
  // Keep the objects that the decoder makes, so the direct calls use the same ones.
  const made = {}
  for (const m of ['createRenderPipeline', 'createBindGroup', 'createBuffer', 'createTexture']) {
    const make = device[m].bind(device)
    device[m] = (d) => (made[m] = make(d))
  }
  const real = createDecoder(device, null, (m) => console.error(m))
  // The same decoder with a pass that does nothing: this shows the decode cost alone.
  const idle = { setPipeline() {}, setIndexBuffer() {}, setBindGroup() {}, drawIndexed() {}, end() {} }
  const fakeObject = () => ({ createView: () => ({}), getCompilationInfo: async () => ({ messages: [] }) })
  const fakeDevice = new Proxy({ queue: { submit() {} }, features: new Set(), pushErrorScope() {}, popErrorScope: async () => null, createCommandEncoder: () => ({ beginRenderPass: () => idle, finish() {} }) },
    { get: (t, k) => t[k] ?? fakeObject })
  const fake = createDecoder(fakeDevice, null, console.error)

  let submit = (...a) => { real.run(...a); fake.run(...a) }
  let pass
  const env = {
    nullblood_submit: (at, n, staging, stagingCount) => submit(e.memory.buffer, at, n, staging, stagingCount),
    nullblood_reply() {},
    calls_nothing: (a, b) => a ^ b,
    calls_bind_at: (i, _g, offset) => pass.setBindGroup(i, made.createBindGroup, [offset]),
    calls_draw_indexed: (n, k, f, b, i) => pass.drawIndexed(n, k, f, b, i),
  }
  const { instance } = await WebAssembly.instantiate(await (await fetch('/calls/game.wasm')).arrayBuffer(), { env })
  const e = instance.exports
  const scene = e.calls_open()
  const view = made.createTexture.createView()

  const direct = (n) => {
    const encoder = device.createCommandEncoder()
    pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] })
    pass.setPipeline(made.createRenderPipeline)
    pass.setIndexBuffer(made.createBuffer, 'uint16')
    e.calls_direct(n)
    pass.end()
    device.queue.submit([encoder.finish()])
  }
  // Median milliseconds of one run. The clock step is 0.1 ms, so each sample has `reps` runs.
  const time = async (reps, fn) => {
    const samples = []
    for (let s = 0; s < 25; s++) {
      const from = performance.now()
      for (let r = 0; r < reps; r++) fn()
      samples.push((performance.now() - from) / reps)
      await device.queue.onSubmittedWorkDone()
    }
    return samples.sort((a, b) => a - b)[12]
  }

  const out = { gpu: `${adapter.info.vendor} ${adapter.info.architecture}` }
  out['one empty call, ns'] = (await time(10, () => e.calls_loop(1_000_000)))
  for (const n of [1000, 10000]) {
    const reps = 20000 / n
    const row = {}
    submit = () => {}
    row.encode = await time(reps * 10, () => e.calls_buffered(scene, n))
    submit = fake.run
    row.encodeDecode = await time(reps * 10, () => e.calls_buffered(scene, n))
    submit = real.run
    row.bufferedWebGPU = await time(reps, () => e.calls_buffered(scene, n))
    row.directWebGPU = await time(reps, () => direct(n))
    out[`${n} draws, ms`] = row
  }
  submit = () => {}
  out['fill 12.8 MB of staging, ms'] = await time(5, () => e.calls_stage(scene, 3_200_000))
  // Kernels: 1M floats.
  const count = 1 << 20
  const at = e.blood_alloc(count * 4, 16) >>> 0
  out['simd kernel 1M f32, ms'] = await time(10, () => e.calls_simd(at, count, 0.0001))
  out['plain loop 1M f32, ms'] = await time(10, () => e.calls_scalar(at, count, 0.0001))
  // Uploads: a device with GPU times, and its own decoder for the objects of `load_open`.
  const timed = await (await navigator.gpu.requestAdapter()).requestDevice({ requiredFeatures: ['timestamp-query'] })
  timed.addEventListener('uncapturederror', (e) => console.error(e.error.message))
  const loadDecoder = createDecoder(timed, null, (m) => console.error(m))
  submit = loadDecoder.run
  const load = e.calls_load_open()
  const median = (list) => +list.sort((a, b) => a - b)[list.length >> 1].toFixed(3)
  const passes = 16
  const cases = [1, 2, 4, 8, 16].flatMap((uploads) => [0, 1].map((spread) => ({ uploads, spread, cpu: [], gpu: [], done: [] })))
  let seen = loadDecoder.times().gpuMs
  for (let round = 0; round < 60; round++) {
    for (const c of cases) {
      const from = performance.now()
      e.calls_load_frame(load, passes, c.uploads, c.spread)
      c.cpu.push(performance.now() - from)
      await timed.queue.onSubmittedWorkDone()
      c.done.push(performance.now() - from)
      while (loadDecoder.times().gpuMs === seen) await new Promise((r) => setTimeout(r)) // The times come a little later.
      seen = loadDecoder.times().gpuMs
      c.gpu.push(loadDecoder.times().gpuMs.total)
      c.submits = loadDecoder.times().submits
    }
  }
  out[`${passes} passes, ms`] = cases.map((c) => `${c.uploads} uploads ${c.spread ? 'between' : 'first'}: ${c.submits} submits, CPU ${median(c.cpu)}, GPU ${median(c.gpu)}, all done ${median(c.done)}`)
  const packs = ['copy of ready words', '16 columns', 'poses to matrices', 'push to a new Vec, then copy']
  out['100k x 16 words, ms'] = {}
  for (const [how, name] of packs.entries()) {
    submit = () => {}
    const pack = await time(5, () => e.calls_load_pack(load, how))
    submit = loadDecoder.run
    out['100k x 16 words, ms'][name] = { pack, withUpload: await time(5, () => e.calls_load_pack(load, how)) }
  }
  const before = e.memory.buffer.byteLength
  const got = e.calls_grow(64 << 20)
  out.grow = { before, after: e.memory.buffer.byteLength, got }
  return out
})
await browser.close()
console.log(JSON.stringify(result, null, 1))
if (errors.length) { console.error(`${errors.length} GPU errors: the numbers are not valid`); process.exit(1) }
