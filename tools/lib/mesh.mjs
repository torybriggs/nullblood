/**
 * Code for a page of a game, before it starts. It keeps the draw calls of one picture and repeats them with a shader that writes the number
 * of the triangle in place of its color. So the lines are the real triangles of the game, from its camera, at that tick.
 * The engine and the game do not change. `window.mesh(pass, not)` draws the next picture and gives the numbers and the depth of each pixel.
 * `not` leaves out the pipelines with these names. Their triangles do not count.
 */
export function watchMesh() {
  const codes = new WeakMap(), twins = new WeakMap(), lists = new WeakMap()
  let device, wanted, without, target, counts, seen = [], draws = 0, triangles = 0
  const wrap = (type, name, make) => { const old = type.prototype[name]; type.prototype[name] = make(old) }
  wrap(GPUAdapter, 'requestDevice', (old) => async function (wish = {}) {
    if (!this.features.has('primitive-index')) throw Error('this Chrome has no primitive-index')
    device = await old.call(this, { ...wish, requiredFeatures: [...wish.requiredFeatures ?? [], 'primitive-index'] })
    return device
  })
  for (const name of ['createRenderPipeline', 'createRenderPipelineAsync']) wrap(GPUDevice, name, (old) => function (desc) {
    const made = old.call(this, desc), keep = (p) => { codes.set(p, desc); return p }
    return made.then ? made.then(keep) : keep(made)
  })
  wrap(GPUDevice, 'createBuffer', (old) => function (desc) {
    return old.call(this, desc.usage & GPUBufferUsage.INDIRECT ? { ...desc, usage: desc.usage | GPUBufferUsage.COPY_SRC } : desc)
  })
  /** The same triangles with our pixel shader. Glass, layers and the sky write no depth, so they have no lines. A strip is a sprite: its triangles are only a rectangle. */
  function twin(pipeline) {
    if (twins.has(pipeline)) return twins.get(pipeline)
    const d = codes.get(pipeline), z = d.depthStencil, solid = z && (z.depthWriteEnabled || z.depthCompare === 'equal')
    let made
    if ((solid || !z) && (d.primitive?.topology ?? 'triangle-list') === 'triangle-list') {
      twin.code ??= device.createShaderModule({ code: `enable primitive_index;
        @fragment fn main(@builtin(primitive_index) n: u32, @builtin(position) at: vec4f) -> @location(0) vec2u { return vec2u(n + 1, bitcast<u32>(at.z)); }` })
      made = device.createRenderPipeline({
        layout: d.layout, vertex: d.vertex, primitive: d.primitive, fragment: { module: twin.code, targets: [{ format: 'rg32uint' }] },
        depthStencil: { format: 'depth32float', depthWriteEnabled: !!z, depthCompare: z ? 'greater' : 'always' },
      })
    }
    twins.set(pipeline, made)
    return made
  }
  wrap(GPUCommandEncoder, 'beginRenderPass', (old) => function (desc) {
    const pass = old.call(this, desc)
    seen.push(desc.label)
    if (wanted?.test(desc.label)) lists.set(pass, { encoder: this, begin: old, calls: [] })
    return pass
  })
  for (const name of ['setPipeline', 'setBindGroup', 'setVertexBuffer', 'setIndexBuffer', 'draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect', 'setViewport', 'setScissorRect']) {
    wrap(GPURenderPassEncoder, name, (old) => function (...args) {
      // The host gives the offsets as a part of the memory of the game, which changes.
      lists.get(this)?.calls.push([old, name, args[2] instanceof Uint32Array ? [args[0], args[1], [...args[2].slice(args[3], args[3] + args[4])]] : args])
      return old.apply(this, args)
    })
  }
  wrap(GPURenderPassEncoder, 'end', (old) => function () {
    old.call(this)
    const list = lists.get(this)
    if (!list || !list.calls.length) return
    const again = list.begin.call(list.encoder, {
      label: 'mesh', colorAttachments: [{ view: target.ids.createView(), clearValue: [0, 0, 0, 0], loadOp: target.used ? 'load' : 'clear', storeOp: 'store' }],
      depthStencilAttachment: { view: target.depth.createView(), depthClearValue: 0, depthLoadOp: target.used ? 'load' : 'clear', depthStoreOp: 'store' },
    })
    target.used = true
    let on = false
    const later = []
    for (const [call, name, args] of list.calls) {
      if (name === 'setPipeline') { const other = without?.test(codes.get(args[0]).label) ? undefined : twin(args[0]); on = !!other; if (on) call.call(again, other) }
      else if (!name.startsWith('draw')) call.apply(again, args)
      else if (on && !(name === 'draw' && args[0] === 3)) { // Three vertices with no buffer are a full screen: the sky.
        draws++
        call.apply(again, args)
        // The graphics chip can select what it draws. Then its own numbers say how much that is.
        if (name.endsWith('Indirect')) later.push(args)
        else triangles += Math.floor(args[0] / 3) * (args[1] ?? 1)
      }
    }
    old.call(again)
    for (const [buffer, offset] of later) list.encoder.copyBufferToBuffer(buffer, offset, counts, 8 * target.counted++, 8)
  })
  window.mesh = async (pattern, not) => {
    const { width, height } = document.querySelector('canvas'), row = Math.ceil(width * 8 / 256) * 256
    const make = (format, usage) => device.createTexture({ size: [width, height], format, usage })
    target = { ids: make('rg32uint', GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC), depth: make('depth32float', GPUTextureUsage.RENDER_ATTACHMENT), used: false, counted: 0 }
    counts = device.createBuffer({ size: 8 * 4096, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
    wanted = new RegExp(pattern); without = not && new RegExp(not); seen = []; draws = 0; triangles = 0
    nullblood.draw()
    await nullblood.idle()
    wanted = undefined
    if (!target.used) throw Error(`no pass with the name ${pattern}. This picture has: ${[...new Set(seen)].join(', ')}`)
    const buffer = device.createBuffer({ size: row * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture: target.ids }, { buffer, bytesPerRow: row }, [width, height])
    device.queue.submit([encoder.finish()])
    await buffer.mapAsync(GPUMapMode.READ)
    const all = new Uint32Array(buffer.getMappedRange().slice(0)), ids = new Uint32Array(width * height), depth = new Float32Array(width * height), z = new Float32Array(all.buffer)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = y * row / 4 + x * 2; ids[y * width + x] = all[i]; depth[y * width + x] = z[i + 1] }
    await counts.mapAsync(GPUMapMode.READ)
    const drawn = new Uint32Array(counts.getMappedRange())
    for (let i = 0; i < target.counted; i++) triangles += Math.floor(drawn[2 * i] / 3) * drawn[2 * i + 1]
    counts.destroy()
    buffer.destroy(); target.ids.destroy(); target.depth.destroy()
    return { ids, depth, width, height, draws, triangles, passes: [...new Set(seen)] }
  }
}
