// `value_noise` of the engine: do two cells give their shared corner the same value, and what does it cost? node bench/noise.mjs [webkit|chrome] [cost]
// `split` is the fault of some compilers, written out: the same shader with `i * 0.1031 + 0.1031`. `before` is the code before 2026-12-30.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { underGPU } from '../tools/harness/run.mjs'
import { openChrome } from '../tools/lib/browser.mjs'
import { root } from '../tools/lib/files.mjs'
import { servePages } from '../tools/lib/pages.mjs'
import { withSafari } from '../tools/lib/safari.mjs'

const [browser = 'webkit', cost] = process.argv.slice(2)
await underGPU([], cost ? 'quiet' : true)
const now = readFileSync(join(root, 'engine/r3d/wgsl.blood'), 'utf8').match(/const WGSL_NOISE: str = r"\n([\s\S]*?)\n"/)[1]
const lines = (a, b) => now.replace(/let a = fract\(.*/, `let a = ${a};`).replace(/let b = fract\(.*/, `let b = ${b};`)
const code = {
  now, before: lines('fract((i.x + vec4f(0, 1, 0, 1)) * 0.1031)', 'fract((i.y + vec4f(0, 0, 1, 1)) * 0.1031)'),
  split: lines('fract(i.x * 0.1031 + vec4f(0, 1, 0, 1) * 0.1031)', 'fract(i.y * 0.1031 + vec4f(0, 0, 1, 1) * 0.1031)'),
}
/** Runs in the page. */
async function test(code, cost) {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), device = await adapter.requestDevice(), out = {}
  const faults = []
  device.addEventListener('uncapturederror', (e) => faults.push(e.error.message))
  const COUNT = 65536, bits = {}
  for (const [name, noise] of Object.entries(code)) {
    if (cost) continue
    const module = device.createShaderModule({ code: `${noise}
      @group(0) @binding(0) var<storage, read_write> out: array<vec4f>;
      const FAR = array<f32, 5>(10, 100, 700, 5000, -700);
      @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
        let far = FAR[id.x % 5]; let k = f32(id.x / 5);
        // The same place from the two sides of a border: x is a whole number. The step to the left is the smallest one.
        let at = vec2f(far + floor(far * 0.1 * fract(k * 0.618)), floor(k / 64) + fract(k * 0.37));
        let left = vec2f(bitcast<f32>(bitcast<u32>(at.x) - select(1u, 4294967295u, at.x < 0)), at.y);
        out[id.x] = vec4f(value_noise(left), value_noise(at), value_noise(at * 0.137 + 0.21), far);
      }` })
    const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } })
    const buffer = device.createBuffer({ size: COUNT * 16, usage: 128 | 4 }), read = device.createBuffer({ size: COUNT * 16, usage: 8 | 1 })
    const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass()
    pass.setPipeline(pipeline); pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] }))
    pass.dispatchWorkgroups(COUNT / 64); pass.end()
    encoder.copyBufferToBuffer(buffer, 0, read, 0, COUNT * 16); device.queue.submit([encoder.finish()])
    await read.mapAsync(1)
    const v = new Float32Array(read.getMappedRange().slice(0))
    bits[name] = v
    out[name] = {}
    for (const far of [10, 100, 700, 5000, -700]) {
      let sum = 0, most = 0, n = 0
      for (let i = 0; i < COUNT; i++) if (v[i * 4 + 3] === far) { const d = Math.abs(v[i * 4] - v[i * 4 + 1]); sum += d; most = Math.max(most, d); n++ }
      out[name][`x ${far}`] = `mean ${(sum / n).toFixed(5)}, most ${most.toFixed(4)}`
    }
  }
  if (!cost) {
    const off = [...bits.now].map((x, i) => Math.abs(x - bits.before[i]))
    out['now against before'] = `${off.length} values: ${off.filter((d) => d > 0).length} not equal, ${off.filter((d) => d > 1 / 2550).length} by more than a tenth of a step of 255, ${off.filter((d) => d > 1 / 255).length} by more than a step, most ${off.reduce((a, b) => Math.max(a, b), 0).toExponential(1)}`
  }
  if (cost) {
    const target = device.createTexture({ size: [1920, 1080], format: 'rgba8unorm', usage: 16 }).createView(), pipes = {}, ms = {}
    for (const [name, noise] of Object.entries(code)) {
      const module = device.createShaderModule({ code: `${noise}
        @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(vec2f(f32((i << 1) & 2), f32(i & 2)) * 2 - 1, 0, 1); }
        @fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f { return vec4f(fbm(at.xy * 0.05, 5), fbm(at.yx * 0.03, 5), fbm(at.xy * 0.01, 5), 1); }` })
      pipes[name] = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: 'rgba8unorm' }] } })
      ms[name] = []
    }
    for (let round = -2; round < 9; round++) for (const [name, pipeline] of Object.entries(pipes)) {
      const from = performance.now()
      for (let i = 0; i < 20; i++) {
        const encoder = device.createCommandEncoder(), pass = encoder.beginRenderPass({ colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store' }] })
        pass.setPipeline(pipeline); pass.draw(3); pass.end(); device.queue.submit([encoder.finish()])
      }
      await device.queue.onSubmittedWorkDone()
      if (round >= 0) ms[name].push((performance.now() - from) / 20)
    }
    for (const [name, list] of Object.entries(ms)) { list.sort((a, b) => a - b); out[name] = `15 value_noise for each pixel of 1920x1080: ${list[4].toFixed(3)} ms (${list[0].toFixed(3)} to ${list[8].toFixed(3)})` }
  }
  return { ...out, faults }
}
const pages = await servePages(() => join(root, 'site/drop.svg'))
const script = `return await (${test})(${JSON.stringify(code)}, ${!!cost})`
try {
  if (browser === 'webkit') await withSafari(async (p) => { await p.open(pages.base); console.log(browser, await p.run(script)) })
  else {
    const chrome = await openChrome(['--enable-unsafe-webgpu'])
    try { const page = await chrome.newPage(); await page.goto(pages.base); console.log(browser, await page.evaluate(`(async () => { ${script} })()`)) } finally { await chrome.close() }
  }
} finally { pages.close() }
process.exit()
