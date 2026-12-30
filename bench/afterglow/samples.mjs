// What do 4 samples cost in Safari? tools/gpu node bench/afterglow/samples.mjs. It draws one full-screen triangle with a slow shader.
// Result of 2026-12-28, Safari on the Mac: 1.55 ms with 1 sample and 5.85 ms with 4. No setting changes it. So Safari runs the
// pixel shader for each sample.
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { root } from '../../tools/lib/files.mjs'
import { FRAMES, withSafari } from '../../tools/lib/safari.mjs'
const port = 5900 + Math.floor(Math.random() * 90)
const server = spawn(join(root, 'tools/serve'), [`${port}`], { stdio: 'ignore' })
process.once('exit', () => server.kill())
await new Promise((r) => setTimeout(r, 400))
const rows = await withSafari(async ({ open, run }) => { await open(`http://localhost:${port}/bench/`); await new Promise((r) => setTimeout(r, 1000)); return run(FRAMES + `
const ad = await navigator.gpu.requestAdapter() ?? await navigator.gpu.requestAdapter(), d = await ad.requestDevice(); let err = ''; d.addEventListener('uncapturederror', (e) => { err ||= e.error.message })
const W = 1902, H = 1074
const code = (io, use, loops) => \`struct O { @builtin(position) p: vec4f, \${io} }
@vertex fn v(@builtin(vertex_index) i: u32) -> O { var o: O; let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.p = vec4f(q * 2.0 - 1.0, 0.05, 1.0); \${use[0]} return o; }
@fragment fn f(\${use[2] ?? 'o: O'}) -> @location(0) vec4f { let uv = \${use[1]}; var x = uv.x; for (var i = 0; i < \${loops}; i++) { x = sin(x * 1.7 + uv.y); } return vec4f(x, x, x, 1.0); }\`
const set = ['o.uv = q;', 'o.uv']
const cases = [
 ['plain uv, 2 loops', '@location(0) uv: vec2f', set, 2], ['plain uv, 60', '@location(0) uv: vec2f', set, 60], ['plain uv, 240', '@location(0) uv: vec2f', set, 240],
 ['perspective center, 240', '@location(0) @interpolate(perspective, center) uv: vec2f', set, 240], ['linear center, 240', '@location(0) @interpolate(linear, center) uv: vec2f', set, 240],
 ['perspective centroid, 240', '@location(0) @interpolate(perspective, centroid) uv: vec2f', set, 240], ['perspective sample, 240', '@location(0) @interpolate(perspective, sample) uv: vec2f', set, 240],
 ['position only, 240', '', ['', 'p.xy / 1000.0', '@builtin(position) p: vec4f'], 240],
 ['no depth, 240', '@location(0) uv: vec2f', set, 240, { nodepth: 1 }], ['rgba8, 240', '@location(0) uv: vec2f', set, 240, { format: 'rgba8unorm' }], ['no resolve, 240', '@location(0) uv: vec2f', set, 240, { noresolve: 1 }],
]
const out = []
for (const [name, io, use, loops, o = {}] of cases) {
  const row = [name], mod = d.createShaderModule({ code: code(io, use, loops) }), F = o.format ?? 'rgba16float'
  for (const samples of [1, 4]) {
    const t = (format, s) => d.createTexture({ size: [W, H], format, sampleCount: s, usage: 16 }).createView()
    const hdr = t(F, 1), many = samples > 1 ? t(F, 4) : null, z = o.nodepth ? null : t('depth32float', samples)
    const pipe = await d.createRenderPipelineAsync({ layout: 'auto', vertex: { module: mod }, fragment: { module: mod, targets: [{ format: F }] }, ...(z ? { depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } } : {}), multisample: { count: samples } })
    const times = []
    for (let r = 0; r < 6; r++) {
      const from = performance.now()
      for (let k = 0; k < 6; k++) { const e = d.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [many ? { view: many, ...(o.noresolve ? {} : { resolveTarget: hdr }), loadOp: 'clear', storeOp: 'discard' } : { view: hdr, loadOp: 'clear', storeOp: 'store' }], ...(z ? { depthStencilAttachment: { view: z, depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'discard' } } : {}) }); p.setPipeline(pipe); p.draw(3); p.end(); d.queue.submit([e.finish()]) }
      await d.queue.onSubmittedWorkDone(); if (r > 1) times.push((performance.now() - from) / 6)
    }
    row.push(times.sort((a, b) => a - b)[1].toFixed(2))
  }
  out.push(row)
}
return [out, err]`) }, 45)
for (const r of rows[0]) console.log(r[0].padEnd(26), '1 sample', r[1], ' 4 samples', r[2]); console.log(rows[1])
server.kill()
