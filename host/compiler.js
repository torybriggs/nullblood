// A worker of `apart.js`. It compiles a pipeline, draws nothing with it, and throws it away: the browser keeps the result in its cache, and the page takes it from there.
let device
const made = new Map() // The shaders and layouts of this worker, by the id that they have in the page.

/** `texts` has the method and the descriptor of each object that the pipeline needs. */
function make(texts, id) {
  const [method, json] = texts[id]
  const old = made.get(id)
  if (old?.json === json) return old.object
  const object = device[method](read(texts, json))
  made.set(id, { json, object })
  return object
}

const read = (texts, json) => JSON.parse(json, (_, v) => v?.$ === undefined ? v : make(texts, v.$))

/** What a shader can read, by the `sampleType` of its slot. */
const TEXELS = { depth: 'depth32float', sint: 'r32sint', uint: 'r32uint', 'unfilterable-float': 'r32float' }

/**
 * Safari 26 makes the machine code of a render pipeline at its first draw, not before, so the first picture stopped for 1.2 s
 * (`docs/research/performance.md`). This draws no vertex in a target of one pixel, with a dummy for all that the pipeline needs.
 * The answer is true if the draw was not valid. That is no fault of the game: the page then makes the code at its own first draw.
 */
async function drawNothing(pipeline, { layout, vertex, fragment, depthStencil, multisample }, texts) {
  const label = 'empty draw', sampleCount = multisample?.count ?? 1
  const buffer = (usage) => device.createBuffer({ label, usage, size: 65536 })
  const texture = (format, usage, dimension = '2d', samples = sampleCount) => device.createTexture({
    label, format, usage, sampleCount: samples, dimension: dimension === '3d' ? '3d' : '2d', size: [1, 1, dimension.startsWith('cube') ? 6 : 1],
  }).createView({ dimension })
  const dummy = ({ buffer: b, sampler: s, texture: t, storageTexture: w }) => {
    if (b) return { buffer: buffer(b.type === 'uniform' ? GPUBufferUsage.UNIFORM : GPUBufferUsage.STORAGE) }
    if (s) return device.createSampler(s.type === 'comparison' ? { compare: 'less' } : {})
    if (w) return texture(w.format, GPUTextureUsage.STORAGE_BINDING, w.viewDimension, 1)
    const target = t.multisampled ? GPUTextureUsage.RENDER_ATTACHMENT : 0
    return texture(TEXELS[t.sampleType] ?? 'rgba8unorm', GPUTextureUsage.TEXTURE_BINDING | target, t.viewDimension, t.multisampled ? 4 : 1)
  }
  let bad = false
  device.pushErrorScope('validation')
  try {
    const encoder = device.createCommandEncoder({ label })
    const pass = encoder.beginRenderPass({
      label,
      colorAttachments: (fragment?.targets ?? []).map((t) => t && { view: texture(t.format, GPUTextureUsage.RENDER_ATTACHMENT), loadOp: 'clear', storeOp: 'discard' }),
      ...depthStencil && { depthStencilAttachment: {
        view: texture(depthStencil.format, GPUTextureUsage.RENDER_ATTACHMENT), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard',
        ...depthStencil.format.includes('stencil') && { stencilLoadOp: 'clear', stencilStoreOp: 'discard' },
      } },
    })
    pass.setPipeline(pipeline)
    JSON.parse(texts[layout.$][1]).bindGroupLayouts.forEach(({ $ }, i) => {
      const { entries } = JSON.parse(texts[$][1])
      const group = device.createBindGroup({ label, layout: make(texts, $), entries: entries.map((e) => ({ binding: e.binding, resource: dummy(e) })) })
      pass.setBindGroup(i, group, entries.filter((e) => e.buffer?.hasDynamicOffset).map(() => 0))
    })
    vertex.buffers?.forEach((b, i) => { if (b) pass.setVertexBuffer(i, buffer(GPUBufferUsage.VERTEX)) })
    pass.draw(0)
    pass.end()
    device.queue.submit([encoder.finish()])
    await device.queue.onSubmittedWorkDone()
  } catch { bad = true }
  const error = await device.popErrorScope().catch(() => true)
  return bad || !!error
}

/** A draw that takes this number of ms does not end. The first picture waits for the answer, so the worker then goes on and makes no more draws. */
const LONG = 2000
let draws = true

async function work({ wish, end, job, method, json, texts }) {
  if (wish) {
    const ask = () => navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) // Two times, as in `main.js`.
    try { device = await (await ask() ?? await ask()).requestDevice(wish) } catch {}
    return
  }
  if (end) { device?.destroy(); close(); return }
  const from = performance.now()
  // With no device or a bad shader, the page compiles it by itself and reports the fault.
  let pipeline
  try { pipeline = await device[`${method}Async`](read(texts, json)) } catch {}
  const ready = performance.now()
  let bad = false
  if (pipeline && draws && method === 'createRenderPipeline') {
    let timer
    const late = new Promise((then) => { timer = setTimeout(() => { draws = false; then(true) }, LONG) })
    bad = await Promise.race([drawNothing(pipeline, JSON.parse(json), texts).catch(() => true), late])
    clearTimeout(timer)
  }
  postMessage({ job, ms: ready - from, draw: performance.now() - ready, bad })
}

// One after the other: WebKit reports all pipelines of a worker together, when its last one is ready.
let turn = Promise.resolve()
onmessage = ({ data }) => { turn = turn.then(() => work(data)) }
