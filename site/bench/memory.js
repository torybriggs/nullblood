// The memory of the games that this page opens: what each one uses, and what stays after its end. A phone stops a page
// that uses too much, and gives no reason. So the last note stays in the storage, and the next start of the page reads it.

const NOTE = 'nullblood-bench-note'
/** Bytes for each texel. Other formats of the engine use 4. */
const BYTES = {
  'bc7-rgba-unorm-srgb': 1, r8unorm: 1, r8uint: 1, r16float: 2, rg8unorm: 2, r16uint: 2, depth16unorm: 2, 'depth32float-stencil8': 8,
  rg32float: 8, rgba16float: 8, rg32uint: 8, rgba16uint: 8, rgba16sint: 8, rgba32float: 16, rgba32uint: 16,
}

function textureBytes(t) {
  let texels = 0
  for (let mip = 0; mip < t.mipLevelCount; mip++) {
    const depth = t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> mip) : t.depthOrArrayLayers
    texels += Math.max(1, t.width >> mip) * Math.max(1, t.height >> mip) * depth
  }
  return texels * t.sampleCount * (BYTES[t.format] ?? 4)
}

/** Counts the buffers and textures of the devices in `win`. The screen has three pictures of the canvas more. */
export function trackMemory(win) {
  const live = new Map() // Each buffer and texture, to its bytes.
  let gpu = 0, peak = 0
  const drop = (object) => { gpu -= live.get(object) ?? 0; live.delete(object) }
  for (const [type, method, bytes] of [['GPUTexture', 'createTexture', textureBytes], ['GPUBuffer', 'createBuffer', (b) => b.size]]) {
    const device = win.GPUDevice.prototype, { prototype } = win[type]
    const create = device[method], destroy = prototype.destroy
    device[method] = function (desc) {
      const object = create.call(this, desc)
      live.set(object, bytes(object))
      gpu += live.get(object)
      peak = Math.max(peak, gpu)
      return object
    }
    prototype.destroy = function () { drop(this); destroy.call(this) }
  }
  return {
    /** `top` has the largest objects of this moment in MB. */
    now() {
      const canvas = win.document.querySelector('canvas')
      const sums = new Map()
      for (const [object, bytes] of live) {
        const name = object.label || 'no label'
        sums.set(name, (sums.get(name) ?? 0) + bytes)
      }
      const top = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, bytes]) => [`${label}`, Math.round(bytes / 2 ** 20 * 10) / 10])
      return { gpu, peak, canvas: canvas ? canvas.width * canvas.height * 4 * 3 : 0, objects: live.size, wasm: win.nullblood?.perf().memory, top }
    },
    /** Frees all of it now. Without this, it can stay until the browser collects the old page. */
    free() { for (const object of [...live.keys()]) object.destroy() },
  }
}

/** The same for WebGL 2. It counts what the page asks for: the browser can use more. The page must not have a context yet. */
export function trackWebGL(win) {
  const { prototype } = win.WebGL2RenderingContext, live = new Map(), G = prototype
  const texel = {
    [G.R8]: 1, [G.R16F]: 2, [G.RG8]: 2, [G.DEPTH_COMPONENT16]: 2, [G.RGBA16F]: 8, [G.RG32F]: 8, [G.DEPTH32F_STENCIL8]: 8, [G.RGBA32F]: 16,
  }
  let gpu = 0, peak = 0
  const BOUND = {
    [G.TEXTURE_2D]: G.TEXTURE_BINDING_2D, [G.TEXTURE_3D]: G.TEXTURE_BINDING_3D, [G.TEXTURE_2D_ARRAY]: G.TEXTURE_BINDING_2D_ARRAY,
    [G.RENDERBUFFER]: G.RENDERBUFFER_BINDING, [G.ARRAY_BUFFER]: G.ARRAY_BUFFER_BINDING, [G.ELEMENT_ARRAY_BUFFER]: G.ELEMENT_ARRAY_BUFFER_BINDING,
    [G.UNIFORM_BUFFER]: G.UNIFORM_BUFFER_BINDING,
  }
  /** `part`: one level of one face. Without it, the call gives all of the object. */
  const add = (gl, target, bytes, part = 'all') => {
    const object = gl.getParameter(BOUND[target] ?? G.TEXTURE_BINDING_CUBE_MAP)
    if (!object) return
    const parts = live.get(object) ?? new Map()
    gpu += bytes - (parts.get(part) ?? 0)
    parts.set(part, bytes)
    live.set(object, parts)
    peak = Math.max(peak, gpu)
  }
  const hook = (name, note) => { const real = prototype[name]; prototype[name] = function (...a) { const out = real.apply(this, a); note(this, ...a); return out } }
  const chain = (levels, w, h, d = 1) => { let sum = 0; for (let i = 0; i < levels; i++) sum += Math.max(1, w >> i) * Math.max(1, h >> i) * d; return sum }
  hook('texStorage2D', (gl, target, levels, format, w, h) => add(gl, target, chain(levels, w, h) * (texel[format] ?? 4) * (target === G.TEXTURE_CUBE_MAP ? 6 : 1)))
  hook('texStorage3D', (gl, target, levels, format, w, h, d) => add(gl, target, chain(levels, w, h, d) * (texel[format] ?? 4)))
  hook('texImage2D', (gl, target, level, format, ...a) => {
    const [w, h] = a.length > 3 ? a : [a[2].width, a[2].height]
    add(gl, target, w * h * (texel[format] ?? 4), `${target} ${level}`)
  })
  hook('renderbufferStorage', (gl, target, format, w, h) => add(gl, target, w * h * (texel[format] ?? 4)))
  hook('renderbufferStorageMultisample', (gl, target, samples, format, w, h) => add(gl, target, w * h * Math.max(1, samples) * (texel[format] ?? 4)))
  hook('bufferData', (gl, target, data, _usage, _from, length) => add(gl, target, typeof data === 'number' ? data : length ? length * data.BYTES_PER_ELEMENT : data?.byteLength ?? 0))
  for (const name of ['deleteTexture', 'deleteRenderbuffer', 'deleteBuffer']) hook(name, (_gl, object) => {
    for (const bytes of live.get(object)?.values() ?? []) gpu -= bytes
    live.delete(object)
  })
  return {
    now() {
      const canvas = win.document.querySelector('canvas')
      return { gpu, peak, canvas: canvas ? canvas.width * canvas.height * 4 * 3 : 0, objects: live.size }
    },
  }
}

const closed = [] // Weak references to the games that ended. The browser has not collected those that still answer.
export const remember = (game) => { closed.push(new WeakRef(game)) }
export const alive = () => closed.filter((ref) => ref.deref()).length

/** Says what the page does now. It survives a stop of the page. */
export const note = (text) => localStorage.setItem(NOTE, JSON.stringify({ text, at: Math.round(performance.now()), left: false }))
/** A new run has no page before it. */
export const forget = () => localStorage.removeItem(NOTE)
// A person or a link that takes the page away gives this event. A browser that stops the page does not.
addEventListener('pagehide', () => {
  const last = JSON.parse(localStorage.getItem(NOTE) ?? 'null')
  if (last) localStorage.setItem(NOTE, JSON.stringify({ ...last, left: true }))
})

/** How this page started. `stoppedByBrowser` is true if the page before it had no normal end. */
export function pageStart() {
  const last = JSON.parse(localStorage.getItem(NOTE) ?? 'null')
  return { navigation: performance.getEntriesByType('navigation')[0]?.type, stoppedByBrowser: last ? !last.left : undefined, last }
}
