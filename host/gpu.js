// Runs the command buffers that `engine/gfx/gpu.blood` writes. One loop, no per-object state.
// The order of the commands is the order on the GPU. A queue write runs before each pass that is not
// submitted yet, so an upload after a pass submits that pass first.
import { createLate, decoded } from './late.js'
import { createTimer } from './timer.js'

const CREATE = [
  'createBuffer', 'createTexture', 'view', 'createSampler', 'createShaderModule', 'createBindGroupLayout',
  'createPipelineLayout', 'createBindGroup', 'createRenderPipeline', 'createComputePipeline', 'pass', 'computePass',
]
const CANVAS = 1 // The id of the canvas view in `engine/gfx/desc.blood`.
const text = new TextDecoder()
const TEXELS = 1 << 20 // The most texels of late pictures that go to the GPU in one frame of play: 4 MB.
/** The longest time in ms that the game stands still for a file. */
const LONGEST = 60_000

/** Blood reads whole words. */
function padded(bytes) {
  if (bytes.byteLength % 4 === 0) return bytes
  const words = new Uint8Array((bytes.byteLength + 3) & ~3)
  words.set(new Uint8Array(bytes))
  return words.buffer
}

/**
 * True if the pipelines must compile one after the other, and not all at the same time. `wish` is `?compile=one` or `?compile=all`.
 * It is a workaround for a probable fault of the NVIDIA driver on Linux: the GPU was lost while many pipelines compiled.
 * The cause is not proven. The test and its numbers: `docs/research/nvidia-linux.md`.
 */
export const oneAtATime = ({ vendor }, platform, wish) => wish ? wish === 'one' : vendor === 'nvidia' && platform.startsWith('Linux')

/**
 * `fail(message)` gets each GPU error. `deliver(id, arrayBuffer)` gets the answer of each read.
 * `timing` selects the GPU times, which need a read in most frames. `mark` runs after each of these reads.
 * `oneByOne`: the answer of `oneAtATime`.
 * `helpers` (`apart.js`) compile the pipelines of the start in workers before the page does.
 * `past()` gives the time machine of `past.js`, if there is one: it wants each upload and each change of the objects.
 */
export function createDecoder(device, context, fail, deliver, { folder = 'assets', timing = true, oneByOne = false, helpers, mark = () => {}, past = () => {} } = {}) {
  const timer = createTimer(device, timing, mark)
  let objects = []
  // Only buffers and textures change. Two other objects with an equal descriptor are one object, so a resize
  // does not compile a shader again.
  let shared = new Map() // The descriptor of each such object, to its first id.
  let links = new Map() // For each id: its `parts`, the `users` that die with it, its `key` and the `first` equal id.
  let epoch = 0 // Counts the resets, so that a late read of an old run is dropped.
  let closed = false
  let canvas = null // The canvas view of this frame.
  let loading = null // During `load` or a wait: the pipelines and files to wait for, and the command buffers that wait for them.
  // A pipeline of the start that is not compiled yet, by its first id: `ids` are all its ids, `compile` starts it.
  let pending = new Map()
  let quiet = false // True: `finish` starts no pipeline. The game selects it for play.
  let wake = () => {}
  let busy = 0 // The pipelines that compile now.
  let compiled = false // One of them compiled since the last question.
  let turn = Promise.resolve() // With `oneByOne`: ends with the last pipeline that waits.
  const inTurn = (start) => oneByOne ? (turn = turn.then(start, start)) : start()
  const counted = (compile) => { busy++; return compile.finally(() => { busy--; compiled = true }) }

  const get = (id) => {
    const o = objects[id]
    if (o === undefined) throw Error(`object ${id} does not exist (never made, or destroyed)`)
    return o
  }

  // `{"$": id}` in a descriptor is the object with that id. The canvas view changes each
  // frame, so its id stays in the descriptor and `beginRender` fills it.
  const revive = (_, v) => {
    if (v === null || typeof v !== 'object' || v.$ === undefined) return v
    return v.$ === CANVAS ? CANVAS : get(v.$)
  }

  const make = {
    view: (desc) => desc.texture.createView(desc),
    computePass: (desc) => ({ desc }),
    pass(desc) {
      const canvasTargets = []
      for (const a of desc.colorAttachments) {
        for (const key of ['view', 'resolveTarget']) if (a[key] === CANVAS) canvasTargets.push([a, key])
      }
      return { desc, canvasTargets }
    },
    createBindGroup(desc) {
      for (const e of desc.entries) {
        const { handle, offset, size } = e.resource
        e.resource = size > 0 ? { buffer: handle, offset, size } : handle
      }
      return device.createBindGroup(desc)
    },
    /** The browser gets the code when a pipeline compiles, so the first picture does not wait for the code of the others. */
    createShaderModule(desc) {
      let module
      return { module: () => (module ??= openModule(desc)) }
    },
  }

  function openModule(desc) {
    const module = device.createShaderModule(desc)
    const started = epoch
    module.getCompilationInfo().then(({ messages }) => {
      if (started !== epoch) return
      const lines = desc.code.split('\n')
      for (const m of messages) {
        // A warning goes to the console only: browsers do not warn about the same things.
        const report = m.type === 'error' ? fail : console.warn
        report(`shader "${desc.label}" ${m.lineNum}:${m.linePos} ${m.type}: ${m.message}\n    ${lines[m.lineNum - 1]?.trim()}`)
      }
    })
    return module
  }

  /** Gives the shader modules to a descriptor of a pipeline. */
  function withModules(desc) {
    for (const stage of [desc.vertex, desc.fragment, desc.compute]) if (stage) stage.module = stage.module.module()
    return desc
  }

  function create(id, kind, json) {
    past()?.change(id)
    const method = CREATE[kind]
    const name = `${method} "${/"label":"([^"]*)"/.exec(json)?.[1] ?? id}"`
    const started = epoch
    const report = (e) => { if (e && started === epoch) fail(`${name}: ${e.message}`) }
    const parts = []
    const key = method + json.replace(/\{"\$":(\d+)\}/g, (all, part) => {
      if (Number(part) === CANVAS) return all
      parts.push(Number(part))
      return `{"$":${links.get(Number(part))?.first ?? part}}`
    })
    helpers?.learn(id, method, json)
    const same = method === 'createBuffer' || method === 'createTexture' ? undefined : shared.get(key)
    links.set(id, { parts, users: new Set(), key, first: same ?? id })
    for (const part of parts) links.get(part)?.users.add(id)
    if (same !== undefined) {
      if (objects[same]) objects[id] = objects[same]
      else pending.get(same)?.ids.push(id)
      return
    }
    shared.set(key, id)
    const failed = (e) => { if (started === epoch) shared.delete(key); report(e) }
    try {
      const desc = JSON.parse(json, revive)
      if (loading && method.endsWith('Pipeline')) {
        let made
        const helped = helpers?.start(method, json)
        const compile = () => started === epoch ? counted(device[`${method}Async`](withModules(desc))) : Promise.resolve()
        const entry = { ids: [id], compile: () => (made ??= inTurn(helped ? () => helped().then(compile) : compile).then((p) => {
          if (started === epoch) for (const i of entry.ids) if (links.has(i)) objects[i] = p
        }, failed).then(() => { if (started === epoch) pending.delete(id) })) }
        pending.set(id, entry)
        return
      }
      // The scope gives the name of the object to an error in any browser.
      device.pushErrorScope('validation')
      try { objects[id] = make[method] ? make[method](desc) : device[method](method.endsWith('Pipeline') ? withModules(desc) : desc) }
      finally { device.popErrorScope().then(report, () => {}) }
    } catch (e) { failed(e) }
  }

  /** Forgets an object and all that use it: a view of a texture, a group or a pass with that view. */
  function release(id) {
    const link = links.get(id)
    if (!link) return
    past()?.change(id)
    links.delete(id)
    objects[id] = undefined
    if (link.first === id) shared.delete(link.key)
    for (const part of link.parts) links.get(part)?.users.delete(id)
    for (const user of link.users) release(user)
  }

  /**
   * Copies the `bytes` bytes of equal blocks in `buffer` to all levels of a new packed texture, again and again. It submits its own commands,
   * before all others of this frame, so the game can ask for it in a pass.
   */
  function fillBlocks(buffer, bytes, texture) {
    const own = device.createCommandEncoder({ label: 'fill blocks' })
    for (let mipLevel = 0; mipLevel < texture.mipLevelCount; mipLevel++) {
      const [wide, high] = [texture.width, texture.height].map((texels) => Math.ceil(Math.max(1, texels >> mipLevel) / 4) * 4) // A level of 2 texels has a full block too.
      const bytesPerRow = Math.ceil(wide / 64) * 256, rows = Math.floor(bytes / bytesPerRow) * 4
      for (let y = 0; y < high; y += rows) own.copyBufferToTexture({ buffer, bytesPerRow }, { texture, mipLevel, origin: [0, y] }, [wide, Math.min(rows, high - y)])
    }
    device.queue.submit([own.finish()])
  }

  function read(encoder, id, from, offset, size) {
    const to = device.createBuffer({ label: 'read', size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
    try { encoder.copyBufferToBuffer(from, offset, to, 0, size) } catch (e) { to.destroy(); throw e }
    const started = epoch
    return {
      free: () => to.destroy(),
      start: () => to.mapAsync(GPUMapMode.READ).then(() => {
        if (started === epoch) deliver(id, to.getMappedRange())
      }).catch((e) => { if (started === epoch) fail(`read ${id}: ${e.message}`) }).finally(() => to.destroy()),
    }
  }

  // Files of the game as they came, so that a reset does not load them again. A decoded picture is large: it goes away after its upload.
  const files = new Map()
  const IMAGE = /\.(png|jpe?g|webp)$/i
  const coming = new Set() // The files and pictures whose answer the game waits for.
  const owed = new Map() // The same for each answer that a frame can need, by its id.
  const track = (work, id) => {
    coming.add(work)
    if (id !== undefined) owed.set(id, work)
    work.finally(() => { coming.delete(work); settled(id, work) })
  }

  let lacking = [] // The answers that the frame of now needs and does not have (`Gpu.need_file`). `early` finds them.
  let stand = null // The game stands still for these answers: a timer for each id, and the promise of the last one.
  /** An answer came, or it never comes. After a reset the ids start again, so the work says which one it is. */
  function settled(id, work) {
    if (owed.get(id) !== work) return
    owed.delete(id)
    if (!stand?.ids.has(id)) return
    clearTimeout(stand.ids.get(id))
    stand.ids.delete(id)
    if (!stand.ids.size) endStand()
  }
  function endStand() {
    for (const timer of stand?.ids.values() ?? []) clearTimeout(timer)
    stand?.resolve()
    stand = null
  }
  /** Nothing ticks until the answer is there. A line that hangs must not hold the game for always: then it goes on, and the answer can still come. */
  function standFor(id) {
    const work = owed.get(id)
    if (!work || stand?.ids.has(id)) return
    stand ??= { ids: new Map(), ...Promise.withResolvers() }
    stand.ids.set(id, setTimeout(() => { console.warn(`A file did not come in ${LONGEST / 1000} s. The game goes on without it.`); settled(id, work) }, LONGEST))
  }

  /** Starts to load a file, or gives the one that is there. */
  function file(name) {
    let entry = files.get(name)
    if (!entry) {
      entry = { content: null }
      entry.done = fetch(`${folder}/${name}`).then(async (answer) => {
        if (!answer.ok) throw Error(`status ${answer.status}`)
        if (IMAGE.test(name)) entry.source = await answer.blob()
        else entry.content = padded(await answer.arrayBuffer())
      }).catch((e) => fail(`assets/${name}: ${e.message}`))
      files.set(name, entry)
    }
    return entry
  }

  const pictures = new Map() // The decoded pictures that a frame waits for, by name and size.

  /** A picture file at the size of `texture`. `content` is empty until it is there, and if the file is bad. */
  function picture(name, texture) {
    const key = `${texture.width} x ${texture.height} ${name}`
    let it = pictures.get(key)
    if (!it) {
      const entry = file(name)
      it = { content: null }
      it.done = entry.done.then(async () => { if (entry.source) it.content = await decoded(entry.source, texture) })
        .catch((e) => fail(`assets/${name}: ${e.message}`)).then(() => {
          it.settled = true
          if (pictures.get(key) !== it) it.content?.close() // A reset came first.
        })
      pictures.set(key, it)
    }
    return it
  }

  /** After the frames that used them: the GPU has these pictures now. */
  function dropPictures() {
    for (const [key, it] of pictures) if (it.settled) { it.content?.close(); pictures.delete(key) }
  }

  /** Gives a file to the game. Never at once: this can run in a call from the game. */
  function sendFile(id, name) {
    const started = epoch
    const entry = file(name)
    track(entry.done.then(() => { if (entry.content && started === epoch) deliver(id, entry.content) }).catch((e) => fail(`assets/${name}: ${e.message}`)), id)
  }

  /** Draws a letter or a word for the game. A capture waits for it. */
  function sendLetters(id, size, margin, what) {
    const started = epoch
    const work = import('./letters.js').then(({ drawLetters }) => drawLetters(what, size, margin, fail, folder))
    track(work.then((letters) => { if (started === epoch) deliver(id, letters) }).catch((e) => fail(`letters: ${e.message}`)))
  }

  /** Puts a picture in a texture. `hold` has waited for it, so the next pass sees it. */
  function putImage(id, layer, name) {
    const texture = get(id)
    const { content } = picture(name, texture)
    if (content) device.queue.copyExternalImageToTexture({ source: content }, { texture, origin: [0, 0, layer] }, [texture.width, texture.height])
  }

  let limited = false // `limit` sets it: the player sees frames now.
  let left = TEXELS, over = null // What this frame can still take, and the promise of the next frame.
  const nextFrame = () => new Promise((done) => { requestAnimationFrame(done); setTimeout(done, 1000) }) // A hidden page has no frames.
  /** Waits until a frame has room for `texels`. */
  async function room(texels) {
    if (!limited) return
    while (left < texels && over) await over
    left -= texels
    over ??= nextFrame().then(() => { left = TEXELS; over = null })
  }

  let downloads = Promise.resolve()
  /** Waits until one more download can start: one in each frame of play. On a phone, a frame with 13 calls of `fetch` took 44 ms, and 6 ms is usual. */
  const download = () => (limited ? (downloads = downloads.then(nextFrame)) : Promise.resolve())

  const late = createLate()
  let line = Promise.resolve() // One late picture after the other, so only one is in memory as texels.

  /** The bytes of a picture file, when its turn comes. Nothing if nobody needs it then. */
  const downloaded = (name, live) => download().then(() => live() && fetch(`${folder}/${name}`)).then((answer) => {
    if (answer && !answer.ok) throw Error(`status ${answer.status}`)
    return answer && answer.blob()
  })

  /** Copies a decoded picture, a part in each frame of play. The answer is true if all of it is there. */
  async function putRows(image, texture, layer, live) {
    const rows = Math.max(1, Math.floor(TEXELS / texture.width)), size = [texture.width, texture.height]
    // A picture of more than one frame goes to a texture that nobody sees, and then all of it at once.
    const aside = limited && rows < texture.height && device.createTexture({ label: 'late picture', size, format: texture.format, usage: 1 | 2 | 16 }) // COPY_SRC | COPY_DST | RENDER_ATTACHMENT
    try {
      for (let y = 0; y < texture.height; y += rows) {
        const high = Math.min(rows, texture.height - y), part = await image.rows(y, high)
        await room(texture.width * high)
        if (live()) device.queue.copyExternalImageToTexture({ source: part.source, origin: [0, part.y] }, aside ? { texture: aside, origin: [0, y] } : { texture, origin: [0, y, layer] }, [texture.width, high])
        part.close()
        if (!live()) return false
      }
      if (aside) {
        const copy = device.createCommandEncoder()
        copy.copyTextureToTexture({ texture: aside }, { texture, origin: [0, 0, layer] }, size)
        device.queue.submit([copy.finish()])
      }
      return true
    } finally { if (aside) aside.destroy() }
  }

  /**
   * Puts a picture in a texture while the game goes on, at the size of the texture. It is `size` bytes of a file, or with 0 the full file, and then no copy
   * of the file stays here. The answer is 1, or 0 for a bad picture.
   */
  async function putPart(id, to, layer, offset, size, name) {
    const started = epoch
    const texture = get(to)
    const live = () => started === epoch && objects[to] === texture // The game can destroy it during the wait.
    const wrong = (e) => { if (started === epoch) fail(`assets/${name}: ${e.message}`) }
    const bytes = size ? file(name).done.then(() => files.get(name).content && new Blob([new Uint8Array(files.get(name).content, offset, size)])).catch(wrong)
      : downloaded(name, live).catch(wrong)
    const work = line.then(async () => {
      const source = await bytes
      const image = source && live() ? await late.open(source, texture).catch((e) => { if (!size) wrong(e) }) : undefined
      const good = image && await putRows(image, texture, layer, live).catch(wrong)
      image?.close()
      if (started === epoch) deliver(id, new Uint32Array([good ? 1 : 0]).buffer)
    })
    line = work.catch(() => {})
    return work
  }

  const opened = new Map() // The late pictures whose rows the game asks for, by their name: the id of the first answer.

  /** Opens a late picture. It keeps its place in the line until `close`, because only one is in memory as texels. */
  function openPicture(id, width, height, strip, rows, name) {
    const ended = Promise.withResolvers(), closed = Promise.withResolvers()
    const live = () => opened.get(id) === it
    const bytes = downloaded(name, live)
    bytes.catch(() => {}) // `putNextRows` tells it.
    const image = line.then(async () => { // A picture that the game closed holds nobody back with its download.
      const source = await Promise.race([bytes, closed.promise])
      return source && live() ? late.open(source, { width, height }) : undefined
    })
    const it = {
      name, width, height, strip, rows, image, live, y: 0, work: undefined,
      close() {
        if (live()) opened.delete(id)
        closed.resolve()
        Promise.allSettled([image, it.work]).then(([{ value }]) => { value?.close(); ended.resolve() })
      },
    }
    opened.set(id, it)
    line = ended.promise
  }

  /** Puts the next rows of an open picture in its strip. The answer `id` is 1, or 0 for a bad picture. After the last rows the picture closes itself. */
  async function putNextRows(id, picture) {
    const it = opened.get(picture)
    if (!it) return
    const { y } = it, high = Math.min(it.rows, it.height - y)
    it.y += high
    let good = false
    it.work = (async () => {
      const image = await it.image
      const part = image && it.live() && await image.rows(y, high)
      if (!part) return
      await room(it.width * high)
      const texture = objects[it.strip]
      if (it.live() && texture) {
        device.queue.copyExternalImageToTexture({ source: part.source, origin: [0, part.y] }, { texture }, [it.width, high])
        good = true
      }
      part.close()
    })().catch((e) => { if (it.live()) fail(`assets/${it.name}: ${e.message}`) })
    await it.work
    if (!it.live()) return // The game closed it.
    if (!good || it.y >= it.height) it.close()
    deliver(id, new Uint32Array([good ? 1 : 0]).buffer)
  }

  /** Compiles a pipeline while the game goes on, and tells it when that is done. An error goes to `fail`, as for each other pipeline. */
  async function tellCompiled(id, pipeline) {
    const started = epoch
    await pending.get(links.get(pipeline)?.first)?.compile()
    await null // Never in a call from the game.
    if (started === epoch) deliver(id, new Uint32Array([1]).buffer)
  }

  let encoder = null
  let submits = 0
  const open = () => (encoder ??= device.createCommandEncoder())
  const flush = () => {
    if (!encoder) return
    device.queue.submit([encoder.finish()])
    encoder = null
    submits++
  }

  /**
   * Runs `open`, which makes the objects of a game and draws its first picture. The page stays alive while the pipelines
   * of that picture compile, all at the same time (but see `oneAtATime`). A pipeline that `View.open` asks for with
   * `Gpu.need` compiles during the first draw. The commands run after that. `finish` compiles the other pipelines.
   * The first picture also waits for each file that the game asks for before `firstDraw`.
   */
  async function load(open, tell) {
    loading = { ...waiting(), opening: true, keeps: true }
    open()
    loading.opening = false
    helpers?.close()
    await resume(tell)
  }

  const waiting = () => ({ files: [], needs: new Set(), buffers: [] })

  /** From here on, a file that a `draw` asks for stops nothing: the game asks for its words in each `draw`. */
  function firstDraw() { if (loading) loading.keeps = false }

  /** Waits for what the held command buffers need, and runs them. `tell` gets the part that is ready, 0 to 1. */
  async function resume(tell = () => {}) {
    const { files, needs, buffers } = loading
    const started = epoch
    for (let seen = -1; seen !== buffers.length;) { // A buffer that comes during the wait can need more.
      seen = buffers.length
      const work = [...files, ...[...needs].map((id) => pending.get(id)?.compile()).filter(Boolean)]
      let done = 0
      await Promise.all(work.map((one) => one.then(() => tell(++done / work.length))))
      if (started !== epoch) return
    }
    loading = null
    for (const b of buffers) typeof b === 'function' ? b() : run(...b, true)
    dropPictures()
  }

  /**
   * Compiles the pipelines that the first picture did not need, one after the other, so that frames can run between them.
   * Then no frame waits. A pipeline that fails gives its error to `fail`. With `polite`, it stops while the game is `quiet`.
   */
  async function finish(polite = false) {
    const started = epoch
    while (started === epoch && (pending.size || loading)) {
      if (loading && (quiet && polite || !pending.size)) await loading.done
      else if (quiet && polite) await new Promise((done) => { wake = done })
      else await pending.values().next().value.compile()
    }
    if (started === epoch) helpers?.end()
  }

  function setQuiet(on) {
    quiet = on
    if (!on) wake()
  }

  /**
   * True if a command buffer uses a pipeline that is not compiled yet, or one that it makes itself, or loads a picture that is not there yet.
   * It also fills `lacking`. Such a buffer runs at once, because it can ask for the file itself, but nobody sees its picture.
   */
  function early(memory, at, count) {
    const u = new Uint32Array(memory, at, count)
    const own = new Set(), asks = new Set()
    let waits = false
    lacking = []
    const late = (id) => own.has(id) || pending.has(links.get(id)?.first)
    for (let i = 0; i < count && u[i] >>> 8; i += u[i] >>> 8) {
      const op = u[i] & 255, id = u[i + 1]
      if (op === 1) own.add(id)
      else if (op === 24 || op === 26) asks.add(id)
      else if (op === 38) { if (owed.has(id) || asks.has(id)) lacking.push(id) }
      else if (op === 25) { if (!objects[id] || !picture(readText(memory, at, u, i + 3), objects[id]).settled) waits = true }
      else if ((op === 8 || op === 29) && late(id) || op === 27 && late(id) && late(u[i + 2])) waits = true
    }
    return waits
  }

  /** The canvas of a frame that lacks an answer: the player keeps the last picture. It goes away after the submit. */
  const unseen = () => device.createTexture({ label: 'unseen', size: [context.canvas.width, context.canvas.height], format: 'bgra8unorm', viewFormats: ['bgra8unorm-srgb'], usage: 16 }) // RENDER_ATTACHMENT

  /** Makes the objects of a command buffer and keeps a copy of the rest for later. */
  function hold(memory, at, count, staging, stagingCount) {
    const u = new Uint32Array(memory, at, count)
    for (let i = 0; i < count; i += u[i] >>> 8) {
      if (u[i] >>> 8 === 0) throw Error(`bad length 0 at word ${i} of ${count}`)
      const op = u[i] & 255
      if (op === 31) stop(readText(memory, at, u, i + 1))
      else if (op === 1) create(u[i + 1], u[i + 2], readText(memory, at, u, i + 3))
      else if (op === 8 || op === 29) loading.needs.add(links.get(u[i + 1])?.first)
      else if (op === 27 && pending.has(links.get(u[i + 1])?.first)) loading.needs.add(links.get(u[i + 2])?.first)
      else if (op === 24) { // The download starts now. `run` gives the words to the game, never in the same frame.
        const { done } = file(readText(memory, at, u, i + 2))
        if (loading.keeps) loading.files.push(done)
      } else if (op === 25) loading.files.push(picture(readText(memory, at, u, i + 3), get(u[i + 1])).done)
    }
    // Now, and not in `resume`: a first draw that makes large meshes runs while the browser compiles.
    for (const id of loading.needs) pending.get(id)?.compile()
    const copy = new Uint32Array(count + stagingCount)
    copy.set(u)
    copy.set(new Uint32Array(memory, staging, stagingCount), count)
    loading.buffers.push([copy.buffer, 0, count, count * 4, stagingCount])
  }

  /** The game says why it stops (`Gpu.stop`). The text needs no place in the commands. */
  const stop = (reason) => { throw Object.assign(Error(reason), { told: true }) }

  /** The text whose length is word `i` of `u`, which starts at byte address `at`. */
  const readText = (memory, at, u, i) => text.decode(new Uint8Array(memory, at + i * 4 + 4, u[i]))

  /**
   * Decodes and submits `count` words at byte address `at` of `memory`. `staging` is the address of the bulk data
   * and `stagingCount` its length in words. `made` is true if the objects exist already.
   */
  function run(memory, at, count, staging, stagingCount, made = false) {
    if (closed) return
    const waits = !loading && early(memory, at, count) && !made
    if (waits) loading = waiting()
    try { if (loading) hold(memory, at, count, staging, stagingCount) } catch (e) { if (waits) loading = null; throw e }
    if (waits) loading.done = resume().catch((e) => fail(e.message))
    if (loading) return
    const u = new Uint32Array(memory, at, count)
    const { queue } = device
    const reads = []
    const dead = [] // A submit fails if it uses a destroyed object, so destroy after the last one.
    let pass = null
    let label = ''
    let i = 0
    canvas = null
    encoder = null
    submits = 0
    const upload = () => {
      if (pass) throw Error('an upload in a pass: put it before `begin`')
      flush()
    }
    try {
      while (i < count) {
        const head = u[i]
        const next = i + (head >>> 8)
        if (next === i || next > count) throw Error(`bad length ${head >>> 8}`)
        const a = u[i + 1], b = u[i + 2], c = u[i + 3], d = u[i + 4]
        switch (head & 255) {
          case 1: if (!made) create(a, b, readText(memory, at, u, i + 3)); break
          case 2: dead.push(get(a)); release(a); break
          case 3:
            upload()
            queue.writeBuffer(get(a), b, memory, staging + c * 4, d * 4)
            past()?.upload(a, b, new Uint8Array(memory, staging + c * 4, d * 4))
            break
          case 4:
            upload()
            queue.writeTexture(
              { texture: get(a), mipLevel: b, origin: [0, u[i + 9], c] }, new Uint32Array(memory, staging + u[i + 8] * 4, u[i + 10]),
              { bytesPerRow: u[i + 7], rowsPerImage: u[i + 5] }, [d, u[i + 5], u[i + 6]])
            break
          case 5: {
            const { desc, canvasTargets } = get(a)
            for (const [attachment, key] of canvasTargets) {
              if (!canvas) {
                const to = lacking.length ? unseen() : context.getCurrentTexture()
                if (lacking.length) dead.push(to)
                canvas = to.createView({ format: 'bgra8unorm-srgb' })
              }
              attachment[key] = canvas
            }
            label = desc.label
            desc.timestampWrites = timer.next(label)
            pass = open().beginRenderPass(desc)
            break
          }
          case 6: {
            const { desc } = get(a)
            label = desc.label
            desc.timestampWrites = timer.next(label)
            pass = open().beginComputePass(desc)
            break
          }
          case 7: pass.end(); pass = null; label = ''; break
          case 8: pass.setPipeline(get(a)); break
          case 9: if (next - i > 3) pass.setBindGroup(a, get(b), u, i + 3, next - i - 3); else pass.setBindGroup(a, get(b)); break
          case 10: pass.setVertexBuffer(a, get(b), c); break
          case 11: pass.setIndexBuffer(get(a), b ? 'uint32' : 'uint16', c); break
          case 12: pass.draw(a, b, c, d); break
          case 13: pass.drawIndexed(a, b, c, d | 0, u[i + 5]); break
          case 14: pass.drawIndirect(get(a), b); break
          case 15: pass.drawIndexedIndirect(get(a), b); break
          case 16: pass.dispatchWorkgroups(a, b, c); break
          case 17: pass.dispatchWorkgroupsIndirect(get(a), b); break
          case 18: pass.setViewport(a, b, c, d, 0, 1); break
          case 19: pass.setScissorRect(a, b, c, d); break
          case 20: console.log(readText(memory, at, u, i + 1)); break
          case 21:
            open().copyBufferToBuffer(get(a), b, get(c), d, u[i + 5])
            past()?.copied(a, b, c, d, u[i + 5])
            break
          case 22: open().copyTextureToTexture({ texture: get(a) }, { texture: get(b) }, [c, d, u[i + 5]]); break
          case 23: reads.push(read(open(), a, get(b), c, d)); break
          case 24: sendFile(a, readText(memory, at, u, i + 2)); break
          case 25: upload(); putImage(a, b, readText(memory, at, u, i + 3)); break
          case 26: track(putPart(a, b, c, d, u[i + 5], readText(memory, at, u, i + 6)).catch((e) => fail(`assets: ${e.message}`)), a); break
          case 32: openPicture(a, b, c, d, u[i + 5], readText(memory, at, u, i + 6)); track(putNextRows(a, a)); break
          case 33: track(putNextRows(a, b)); break
          case 34: opened.get(a)?.close(); break
          case 35: open().copyBufferToTexture({ buffer: get(a), offset: b, bytesPerRow: c }, { texture: get(d), mipLevel: u[i + 5] }, [u[i + 6], u[i + 7]]); break
          case 36: track(tellCompiled(a, b)); break
          case 37: fillBlocks(get(a), b, get(c)); break
          case 27: pass.setPipeline(objects[a] ?? get(b)); break
          case 28: setQuiet(a === 0); break
          case 30: sendLetters(a, new Float32Array(u.buffer, u.byteOffset + (i + 2) * 4, 1)[0], c, readText(memory, at, u, i + 4)); break
          case 31: stop(readText(memory, at, u, i + 1)); break
          case 29: case 38: break // `early` and `hold` look at them.
          default: throw Error('unknown command')
        }
        i = next
      }
      timer.resolve(open())
      flush()
    } catch (e) {
      if (e.told) throw e
      const where = i < count ? `command ${u[i] & 255} at word ${i} of ${count}` : 'submit'
      for (const r of reads) r.free()
      throw Error(`${where}${label && ` in pass "${label}"`}: ${e.message}`, { cause: e })
    } finally { for (const o of dead) o.destroy() }
    timer.read()
    for (const r of reads) r.start()
    for (const id of lacking) standFor(id)
  }

  function reset() {
    epoch++
    if (!loading?.opening) helpers?.end() // The ids start again.
    for (const o of objects) o?.destroy?.()
    objects = []
    shared = new Map()
    links = new Map()
    pending = new Map()
    dropPictures()
    pictures.clear()
    coming.clear()
    owed.clear()
    endStand()
    downloads = Promise.resolve()
    late.end()
    for (const it of opened.values()) it.close()
    line = Promise.resolve() // A download of the old run can take long.
    setQuiet(false)
    if (!loading?.opening) loading = null // `load` resets first and then fills the new list.
  }

  /** Destroys all objects. No command runs after this. */
  function close() {
    closed = true
    helpers?.end()
    reset()
  }

  return {
    run, load, firstDraw, finish, reset, close,
    /** Does `work` after the pictures that wait for a pipeline, or now: a canvas with another size does not fit them. */
    after: (work) => { if (loading) loading.buffers.push(work); else work() },
    /** True while a frame waits for a pipeline, for a picture of `load_image` or for an answer that it needs (`Gpu.need_file`). The game must not run then. */
    waits: () => loading !== null || stand !== null,
    /** Ends when that frame has what it waits for. After a needed answer the game must draw again, with no tick. */
    enough: () => stand?.promise ?? loading?.done,
    /** From now on a late picture takes only a part of each frame. Before that, and in a capture, it goes to the GPU at once. */
    limit: () => { limited = true },
    /** True if a pipeline compiled since the last call. In Safari that stops the pictures, so their times say nothing about the game. */
    compiled: () => { const was = compiled; compiled = false; return was || busy > 0 },
    /** True while a file or a picture that the game asked for is on its way. */
    loads: () => coming.size > 0,
    arrive: () => Promise.all(coming),
    /** Writes to a buffer of the game outside a command buffer. */
    write: (id, offset, data) => device.queue.writeBuffer(get(id), offset, data),
    times: () => ({ ...timer.times(), submits }),
    /** The mean GPU time of each pass since the last call. */
    meanTimes: timer.mean,
    /** The number of live objects. If it grows in play, something is not destroyed. */
    count: () => new Set(objects.filter(Boolean)).size,
  }
}
