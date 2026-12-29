// Hooks at the WebGPU interface of a real game: they leave out draw calls or passes, so the cost of a part shows. The game does not change.
const NOTHING = new Proxy({}, { get: () => () => {} }) // A pass that does no work.

/**
 * Puts the hooks in a game that did not start yet. `partOf(code, label)` names the part of a pipeline. `now.off` is the case that is active:
 * `draw(part, blend)` for the scene pass, `pass(label)`, `pipe(part)` for each render pass, and `zero`, a place in the frame buffer that becomes 0.
 * `single`: one sample in place of four.
 */
export function hook(win, partOf, { single = false } = {}) {
  // `size` is the real size of the last scene pass. `draws` has [part, corners, copies] of each draw call, if it is a list.
  const now = { off: {}, seen: undefined, draws: undefined, passes: new Set(), size: undefined }
  const D = win.GPUDevice.prototype, E = win.GPUCommandEncoder.prototype, P = win.GPURenderPassEncoder.prototype, Q = win.GPUQueue.prototype
  const codes = new WeakMap(), kinds = new WeakMap(), current = new WeakMap(), inScene = new WeakSet()
  const wrap = (type, name, make) => { const real = type[name]; type[name] = make(real) }
  wrap(D, 'createShaderModule', (real) => function (d) { const m = real.call(this, d); codes.set(m, d.code); return m })
  for (const name of ['createRenderPipeline', 'createRenderPipelineAsync']) wrap(D, name, (real) => function (d) {
    const kind = { part: partOf(codes.get(d.vertex.module) ?? '', d.label ?? ''), blend: !!d.fragment?.targets?.[0]?.blend, label: d.label }
    const made = real.call(this, single && d.multisample?.count > 1 ? { ...d, multisample: { count: 1 } } : d)
    if (made.then) return made.then((p) => { kinds.set(p, kind); return p })
    kinds.set(made, kind)
    return made
  })
  if (single) wrap(D, 'createTexture', (real) => function (d) { return real.call(this, d.sampleCount > 1 ? { ...d, sampleCount: 1 } : d) })
  wrap(E, 'beginRenderPass', (real) => function (d) {
    const label = d.label ?? ''
    now.passes.add(label)
    if (now.off.pass?.(label)) return NOTHING
    const pass = real.call(this, single ? { ...d, colorAttachments: [...d.colorAttachments].map((a) => (a?.resolveTarget ? { ...a, view: a.resolveTarget, resolveTarget: undefined, storeOp: 'store' } : a)) } : d)
    if (label === 'scene') { inScene.add(pass); now.size = sizes.get([...d.colorAttachments][0]?.view); now.samples = !single && [...d.colorAttachments][0]?.resolveTarget ? 4 : 1 }
    return pass
  })
  wrap(E, 'beginComputePass', (real) => function (d) {
    now.passes.add(d?.label ?? '')
    return now.off.pass?.(d?.label ?? '') ? NOTHING : real.call(this, d)
  })
  wrap(P, 'setPipeline', (real) => function (p) { current.set(this, kinds.get(p)); return real.call(this, p) })
  for (const name of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) wrap(P, name, (real) => function (...a) {
    const kind = current.get(this)
    if (kind && now.off.pipe?.(kind.part)) return
    if (inScene.has(this) && kind) {
      now.draws?.push([kind.part, a[0], a[1] ?? 1])
      if (now.seen) { const one = now.seen[`${kind.part}${kind.blend ? ', blended' : ''}`] ??= { calls: 0, triangles: 0 }; one.calls++; if (!name.endsWith('Indirect')) one.triangles += Math.floor(a[0] / 3) * (a[1] ?? 1) }
      if (now.off.draw?.(kind.part, kind.blend)) return
    }
    return real.apply(this, a)
  })
  const sizes = new WeakMap()
  wrap(win.GPUTexture.prototype, 'createView', (real) => function (...a) { const view = real.apply(this, a); sizes.set(view, [this.width, this.height]); return view })
  wrap(P, 'setViewport', (real) => function (...a) { if (inScene.has(this)) now.size = [a[2], a[3]]; return real.apply(this, a) })
  const zero = new Uint8Array(4)
  wrap(Q, 'writeBuffer', (real) => function (buffer, offset, ...rest) {
    real.call(this, buffer, offset, ...rest)
    if (now.off.zero && buffer.label === 'frame' && offset === 0) real.call(this, buffer, now.off.zero, zero)
  })
  return now
}
