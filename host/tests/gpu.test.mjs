// node --test host/tests/gpu.test.mjs
// Control the completion order of the device promises, including errors after reset.
import { noGpu } from '../../tools/lib/nogpu.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settle } from 'node:timers/promises'
import { createDecoder, oneAtATime } from '../gpu.js'

globalThis.GPUBufferUsage ??= { MAP_READ: 1, COPY_DST: 8 }
globalThis.GPUMapMode ??= { READ: 1 }

function create(id, kind, desc) {
  const json = new TextEncoder().encode(JSON.stringify(desc))
  const data = new Uint32Array(Math.ceil(json.length / 4))
  new Uint8Array(data.buffer).set(json)
  return [((4 + data.length) << 8) | 1, id, kind, json.length, ...data]
}

const buffer = create(2, 0, { label: 'input', size: 4, usage: 4 })
const read = [(5 << 8) | 23, 3, 2, 0, 4]

function fixture() {
  const errors = [], results = []
  const map = Promise.withResolvers()
  const device = {
    scopes: 0, freed: 0,
    queue: { submit() {} },
    createCommandEncoder: () => ({ copyBufferToBuffer() {}, finish() {} }),
    pushErrorScope() { this.scopes++ },
    popErrorScope() { this.scopes--; return Promise.resolve(null) },
    createBuffer({ label }) {
      if (label === 'input') return { destroy() {} }
      return {
        mapAsync: () => map.promise, getMappedRange: () => new ArrayBuffer(4),
        destroy: () => { this.freed++ },
      }
    },
  }
  const host = createDecoder(device, null, e => errors.push(e), id => results.push(id), { timing: false })
  const run = (...commands) => {
    const u = new Uint32Array(commands.flat())
    host.run(u.buffer, 0, u.length, 0)
  }
  return { device, host, run, map, results, errors }
}

test('a synchronous create failure closes its validation scope', async () => {
  const f = fixture()
  f.device.createBuffer = () => { throw new TypeError('invalid descriptor') }
  f.run(buffer)
  await settle()
  assert.match(f.errors.join(' '), /invalid descriptor/)
  assert.equal(f.device.scopes, 0)
})

test('reset drops validation and shader errors from the previous game', async () => {
  const f = fixture()
  const validation = Promise.withResolvers(), compiler = Promise.withResolvers()
  f.device.popErrorScope = () => validation.promise
  f.device.createShaderModule = () => ({ getCompilationInfo: () => compiler.promise })
  f.run(create(2, 4, { label: 'old', code: 'x' }))
  f.host.reset()
  validation.resolve({ message: 'old validation' })
  compiler.resolve({ messages: [{ type: 'error', message: 'old shader', lineNum: 1, linePos: 1 }] })
  await settle()
  assert.deepEqual(f.errors, [])
})

for (const reset of [false, true]) {
  test('a rejected map frees the read buffer' + (reset ? ' after reset' : ' and reports the error'), async () => {
    const f = fixture()
    f.run(buffer, read)
    if (reset) f.host.reset()
    f.map.reject(new Error('map failed'))
    await settle()
    if (reset) assert.deepEqual(f.errors, [])
    else assert.match(f.errors.join(' '), /map failed/)
    assert.equal(f.device.freed, 1)
    assert.deepEqual(f.results, [])
  })
}

test('a late successful read after reset frees the buffer without delivery', async () => {
  const f = fixture()
  f.run(buffer, read)
  f.host.reset()
  f.map.resolve()
  await settle()
  assert.deepEqual(f.results, [])
  assert.equal(f.device.freed, 1)
})

test('a failed submit frees the read buffer before mapping starts', () => {
  const f = fixture()
  f.device.queue.submit = () => { throw new Error('submit failed') }
  assert.throws(() => f.run(buffer, read), /submit failed/)
  assert.equal(f.device.freed, 1)
})
// Append this test to host/tests/gpu.test.mjs.
test('a short texture upload cannot read the next staged word', () => {
  const f = fixture()
  const bytes = []
  f.device.createTexture = () => ({})
  f.device.queue.writeTexture = (_, src, layout) => {
    const data = ArrayBuffer.isView(src) ? new Uint8Array(src.buffer, src.byteOffset, src.byteLength) : new Uint8Array(src)
    const start = layout.offset ?? 0
    bytes.push(...data.slice(start, start + 8))
  }
  const texture = create(2, 1, { label: 'short', size: [2, 1], format: 'rgba8unorm', usage: 3 })
  const command = [(11 << 8) | 4, 2, 0, 0, 2, 1, 1, 8, 0, 0, 1]
  const words = new Uint32Array([...texture, ...command, 0x11223344, 0xaabbccdd])
  const count = words.length - 2
  f.host.run(words.buffer, 0, count, count * 4)
  assert.deepEqual(bytes, [0x44, 0x33, 0x22, 0x11])
})

function maker(options) {
  const made = []
  const object = (kind) => (desc) => { const o = { kind, desc, createView: () => object('view')({}), destroy() { this.gone = true } }; made.push(o); return o }
  const device = {
    queue: { submit() {} }, createCommandEncoder: () => ({ finish() {} }), pushErrorScope() {}, popErrorScope: async () => null,
  }
  for (const m of ['createTexture', 'createBindGroupLayout', 'createPipelineLayout', 'createBindGroup', 'createRenderPipeline']) device[m] = object(m)
  const waiting = []
  device.createRenderPipelineAsync = (desc) => new Promise((done) => waiting.push(() => done(object('async')(desc))))
  const errors = [], delivered = []
  const host = createDecoder(device, null, (e) => errors.push(e), (id) => delivered.push(id), { timing: false, ...options })
  const run = (...commands) => { const u = new Uint32Array(commands.flat()); host.run(u.buffer, 0, u.length, 0, 0) }
  return { device, host, run, made, waiting, errors, delivered }
}
const ref = (id) => ({ $: id })
const destroy = (id) => [(2 << 8) | 2, id]

test('equal pipelines are one object, also through different ids of equal parts', () => {
  const f = maker()
  for (const at of [10, 20]) {
    f.run(create(at, 5, { label: 'l', entries: [] }), create(at + 1, 6, { bindGroupLayouts: [ref(at)] }), create(at + 2, 8, { label: 'p', layout: ref(at + 1) }))
  }
  assert.deepEqual(f.made.map((o) => o.kind), ['createBindGroupLayout', 'createPipelineLayout', 'createRenderPipeline'])
})

test('the destroy of a texture releases its views and their groups', () => {
  const f = maker()
  f.run(create(2, 1, { label: 't' }), create(3, 2, { texture: ref(2) }), create(4, 7, { label: 'g', entries: [{ binding: 0, resource: { ...ref(3) } }] }))
  f.run(destroy(2))
  assert.equal(f.host.count(), 0)
  assert.throws(() => f.run(destroy(3)), /does not exist/)
})

/** A fixture whose compute pass counts the pipelines that it gets. The pass is object 9. */
function drawer(options) {
  const f = maker(options)
  f.used = []
  f.device.createCommandEncoder = () => ({ finish() {}, beginComputePass: () => ({ setPipeline: (p) => f.used.push(p.desc.label), end() {} }) })
  f.pipeline = (id, label) => create(id, 8, { label })
  f.pass = create(9, 11, { label: 'pass' })
  f.use = (id) => [(2 << 8) | 6, 9, (2 << 8) | 8, id, (1 << 8) | 7]
  return f
}

test('load waits only for the pipelines of the first picture, also through the second of two equal ones', async () => {
  const f = drawer()
  const loaded = f.host.load(() => f.run(f.pass, f.pipeline(2, 'p'), f.pipeline(3, 'p'), f.pipeline(4, 'later'), f.use(3)))
  await settle()
  assert.equal(f.waiting.length, 1)
  assert.deepEqual(f.used, [])
  f.waiting[0]()
  await loaded
  assert.deepEqual(f.used, ['p'])
  const rest = f.host.finish()
  await settle()
  assert.equal(f.waiting.length, 2)
  f.waiting[1]()
  await rest
  f.run(f.use(2), f.use(4))
  assert.deepEqual(f.used, ['p', 'p', 'later'])
  assert.deepEqual(f.errors, [])
})

test('a pipeline that `open` asks for compiles while the first draw runs', async () => {
  const f = drawer()
  let during
  const loaded = f.host.load(() => {
    f.run(f.pass, f.pipeline(2, 'first'), f.pipeline(3, 'later'), [(2 << 8) | 29, 2])
    during = f.waiting.length // Before the page gives the time back to the browser.
    f.run(f.use(2))
  })
  assert.equal(during, 1)
  assert.equal(f.waiting.length, 1)
  f.waiting[0]()
  await loaded
  assert.deepEqual(f.used, ['first'])
  assert.deepEqual(f.errors, [])
})

test('load tells which part of the first picture is ready', async () => {
  const f = drawer()
  const parts = []
  const loaded = f.host.load(() => f.run(f.pass, f.pipeline(2, 'a'), f.pipeline(3, 'b'), f.pipeline(4, 'later'), f.use(2), f.use(3)), (part) => parts.push(part))
  await settle()
  assert.deepEqual(parts, [])
  f.waiting[1]()
  await settle()
  assert.deepEqual(parts, [0.5])
  f.waiting[0]()
  await loaded
  assert.deepEqual(parts, [0.5, 1])
})

test('with `oneByOne` a pipeline starts when the one before it ends, also after a bad one', async () => {
  for (const oneByOne of [false, true]) {
    const f = drawer({ oneByOne })
    const good = f.device.createRenderPipelineAsync
    f.device.createRenderPipelineAsync = (desc) => desc.label === 'bad' ? new Promise((_, no) => f.waiting.push(() => no(Error('bad pipeline')))) : good(desc)
    const loaded = f.host.load(() => f.run(f.pass, f.pipeline(2, 'a'), f.pipeline(3, 'bad'), f.pipeline(4, 'c'), f.use(2), f.use(4), [(2 << 8) | 6, 9, (3 << 8) | 27, 3, 3, (1 << 8) | 7]))
    const started = []
    for (let i = 0; i < 3; i++) {
      await settle()
      started.push(f.waiting.length)
      f.waiting[i]()
    }
    await loaded.catch(() => {})
    assert.deepEqual(started, oneByOne ? [1, 2, 3] : [3, 3, 3])
    assert.match(f.errors.join(' '), /bad pipeline/)
  }
})

test('only NVIDIA on Linux compiles one at a time, and a player can change it', () => {
  const nvidia = { vendor: 'nvidia' }
  assert.equal(oneAtATime(nvidia, 'Linux x86_64', null), true)
  assert.equal(oneAtATime(nvidia, 'Win32', null), false)
  assert.equal(oneAtATime({ vendor: 'amd' }, 'Linux x86_64', null), false)
  assert.equal(oneAtATime({ vendor: 'apple' }, 'MacIntel', null), false)
  assert.equal(oneAtATime(nvidia, 'Linux x86_64', 'all'), false)
  assert.equal(oneAtATime({ vendor: 'apple' }, 'MacIntel', 'one'), true)
})

test('a frame that needs a pipeline of the rest waits for it, and does not compile it again', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later')))
  const rest = f.host.finish()
  f.run(f.use(4))
  assert.equal(f.host.waits(), true)
  assert.deepEqual(f.used, [])
  await settle()
  assert.equal(f.waiting.length, 1)
  f.waiting[0]()
  await rest
  await settle()
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.used, ['later'])
})

test('`compiled` is true during a compile, and one time after it', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later')))
  assert.equal(f.host.compiled(), false)
  const rest = f.host.finish()
  assert.deepEqual([f.host.compiled(), f.host.compiled()], [true, true])
  await settle()
  f.waiting[0]()
  await rest
  assert.deepEqual([f.host.compiled(), f.host.compiled()], [true, false])
})

test('a frame that makes a pipeline equal to one that compiles waits for it', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later')))
  f.run(f.pipeline(5, 'later'), f.use(5))
  assert.deepEqual(f.used, [])
  await settle()
  assert.equal(f.waiting.length, 1)
  f.waiting[0]()
  await f.host.finish()
  assert.deepEqual(f.used, ['later'])
  assert.deepEqual(f.errors, [])
})

test('a second frame during a wait can need another pipeline, and `finish` ends after both', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'a'), f.pipeline(5, 'b')))
  f.run(f.use(4))
  f.run(f.use(5))
  const done = f.host.finish()
  f.waiting[0]()
  await settle()
  assert.deepEqual(f.used, [])
  f.waiting[1]()
  await done
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.used, ['a', 'b'])
  assert.deepEqual(f.errors, [])
})

test('a reset drops the frame that waits', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later')))
  f.run(f.use(4))
  f.host.reset()
  assert.equal(f.host.waits(), false)
  f.waiting[0]()
  await settle()
  assert.deepEqual(f.used, [])
  assert.equal(f.host.count(), 0)
  assert.deepEqual(f.errors, [])
})

test('a group that is made again is the same object, until its texture goes', () => {
  const f = maker()
  const group = (id) => create(id, 7, { label: 'g', entries: [{ binding: 0, resource: ref(3) }] })
  const texture = [create(2, 1, { label: 't' }), create(3, 2, { texture: ref(2) })]
  f.run(...texture, group(4), group(5))
  assert.equal(f.host.count(), 3)
  f.run(destroy(2))
  assert.equal(f.host.count(), 0)
  for (const id of [4, 5]) assert.throws(() => f.run(destroy(id)), /does not exist/)
})

test('a failed create does not become the shared object', () => {
  const f = maker()
  const work = f.device.createRenderPipeline
  f.device.createRenderPipeline = () => { throw Error('no memory') }
  f.run(create(2, 8, { label: 'p' }))
  f.device.createRenderPipeline = work
  f.run(create(3, 8, { label: 'p' }))
  assert.equal(f.errors.length, 1)
  assert.equal(f.host.count(), 1)
})

test('a failed copy of a read frees its buffer', () => {
  const f = fixture()
  f.device.createCommandEncoder = () => ({ copyBufferToBuffer() { throw Error('no copy') }, finish() {} })
  assert.throws(() => f.run(buffer, read), /no copy/)
  assert.equal(f.device.freed, 1)
})

test('a file comes with padded words, never during the call, and not after a reset', async () => {
  const f = fixture()
  const load = [(4 << 8) | 24, 7, 1, 0x78] // The file "x".
  let bytes
  globalThis.fetch = async (path) => { assert.equal(path, 'assets/x'); return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4, 5]).buffer } }
  const host = createDecoder(f.device, null, (e) => f.errors.push(e), (id, b) => { bytes = [id, ...new Uint8Array(b)] }, { timing: false })
  const run = () => { const u = new Uint32Array(load); host.run(u.buffer, 0, u.length, 0, 0) }
  run()
  host.reset()
  await settle()
  assert.equal(bytes, undefined)
  run()
  assert.equal(bytes, undefined)
  await settle()
  assert.deepEqual(bytes, [7, 1, 2, 3, 4, 5, 0, 0, 0])
  assert.deepEqual(f.errors, [])
})

/** A drawer whose downloads end by hand: `f.arrive()`. `f.load(id)` is the command of `load_file`, for a file with the name `name`. */
function loader(name) {
  const f = drawer(), answer = Promise.withResolvers()
  f.asked = []
  globalThis.fetch = (path) => { f.asked.push(path); return answer.promise }
  f.arrive = () => answer.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })
  f.load = (id) => [(4 << 8) | 24, id, 1, name.charCodeAt(0)]
  return f
}

test('a frame in play that waits for a pipeline does not wait for a file that it asks for', async () => {
  const f = loader('a')
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later')))
  f.run(f.load(7), f.use(4))
  assert.equal(f.host.waits(), true)
  assert.deepEqual(f.asked, ['assets/a']) // The download does not wait for the pipeline.
  f.waiting[0]()
  await settle()
  assert.equal(f.host.waits(), false)
  assert.equal(f.host.loads(), true) // So a capture still waits for the file.
  assert.deepEqual(f.used, ['later'])
  assert.deepEqual(f.delivered, [])
  f.arrive()
  await settle()
  assert.deepEqual(f.delivered, [7])
  assert.equal(f.host.loads(), false)
  assert.equal(f.asked.length, 1)
  assert.deepEqual(f.errors, [])
})

test('the first picture waits for a file of `View.open`, and not for a file of the first draw', async () => {
  for (const [name, inOpen] of [['b', true], ['c', false]]) {
    const f = loader(name)
    let up = false
    const loaded = f.host.load(() => {
      f.run(f.pass, f.pipeline(4, 'first'), inOpen ? f.load(7) : [])
      f.host.firstDraw()
      f.run(f.use(4), inOpen ? [] : f.load(7))
    }).then(() => { up = true })
    f.waiting[0]()
    await settle()
    assert.equal(up, !inOpen)
    assert.deepEqual(f.asked, [`assets/${name}`])
    f.arrive()
    await loaded
    await settle()
    assert.deepEqual(f.used, ['first'])
    assert.deepEqual(f.delivered, [7])
    assert.deepEqual(f.errors, [])
  }
})

test('a reset during the wait gives no file to the new game', async () => {
  const f = loader('d')
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later')))
  f.run(f.load(7), f.use(4))
  f.host.reset()
  f.waiting[0]()
  f.arrive()
  await settle()
  assert.deepEqual(f.delivered, [])
  assert.deepEqual(f.used, [])
  assert.deepEqual(f.errors, [])
})

/** A loader with a canvas. `f.seen` has the canvas of each picture: 'canvas', or 'unseen'. `f.show` draws one, and `f.need(id)` is the command of `need_file`. */
function shower(name) {
  const f = loader(name), { device } = f
  f.seen = []
  const view = (kind) => ({ createView: () => kind, destroy() {} })
  const texture = device.createTexture
  device.createTexture = (desc) => desc.label === 'unseen' ? view('unseen') : texture(desc)
  device.createCommandEncoder = () => ({
    finish() {}, beginComputePass: () => ({ setPipeline: (p) => f.used.push(p.desc.label), end() {} }),
    beginRenderPass: ({ colorAttachments: [{ view }] }) => { f.seen.push(view); return { end() {} } },
  })
  f.host = createDecoder(device, { canvas: { width: 4, height: 4 }, getCurrentTexture: () => view('canvas') }, (e) => f.errors.push(e), (id) => f.delivered.push(id), { timing: false })
  f.run = (...commands) => { const u = new Uint32Array(commands.flat()); f.host.run(u.buffer, 0, u.length, 0, 0) }
  f.run(f.pass, create(8, 10, { label: 'show', colorAttachments: [{ view: { $: 1 }, loadOp: 'clear', storeOp: 'store' }] }))
  f.show = [(2 << 8) | 5, 8, (1 << 8) | 7]
  f.need = (id) => [(2 << 8) | 38, id]
  return f
}

test('a picture that needs a file from before stands still, with no shader to wait for, and nobody sees it', async () => {
  const f = shower('e')
  f.run(f.load(7), f.show)
  assert.equal(f.host.waits(), false)
  f.run(f.show, f.need(7)) // The mark comes after the pass.
  assert.equal(f.host.waits(), true)
  assert.deepEqual(f.seen, ['canvas', 'unseen'])
  let over = false
  f.host.enough().then(() => { over = true })
  await settle()
  assert.equal(over, false)
  f.arrive()
  await settle()
  assert.equal(over, true)
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.delivered, [7])
  f.run(f.show, f.need(7)) // The mark of a file that came does nothing.
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.seen, ['canvas', 'unseen', 'canvas'])
  assert.equal(f.asked.length, 1)
  assert.deepEqual(f.errors, [])
})

test('a picture can ask for a file and need it, also while it waits for a pipeline', async () => {
  const f = shower('f')
  await f.host.load(() => f.run(f.pipeline(4, 'later')))
  f.run(f.load(7), f.need(7), f.use(4), f.show)
  f.waiting[0]()
  await settle()
  assert.deepEqual([f.used, f.seen, f.host.waits()], [['later'], ['unseen'], true])
  f.arrive()
  await settle()
  assert.deepEqual([f.delivered, f.host.waits()], [[7], false])
  assert.deepEqual(f.errors, [])
})

test('a file that fails ends the wait, and its mark does nothing after that', async () => {
  const f = shower('g')
  globalThis.fetch = async () => ({ ok: false, status: 404 })
  f.run(f.load(7), f.need(7), f.show)
  assert.equal(f.host.waits(), true)
  await settle()
  assert.equal(f.host.waits(), false)
  f.run(f.need(7), f.show)
  assert.equal(f.host.waits(), false)
  assert.deepEqual([f.seen, f.delivered, f.errors], [['unseen', 'canvas'], [], ['assets/g: status 404']])
})

test('a line that hangs holds the game for a minute only', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'warn', () => {})
  const f = shower('h')
  f.run(f.load(7), f.need(7), f.show)
  t.mock.timers.tick(59_999)
  assert.equal(f.host.waits(), true)
  t.mock.timers.tick(1)
  assert.equal(f.host.waits(), false)
  f.run(f.need(7), f.show)
  assert.equal(f.host.waits(), false)
  f.arrive()
  await settle()
  assert.deepEqual(f.delivered, [7]) // The game can still use it.
  assert.deepEqual(f.errors, [])
})

test('a reset ends the wait, and the old file does not end one of the new game', async () => {
  const f = shower('i')
  f.run(f.load(7), f.need(7), f.show)
  f.host.reset()
  assert.equal(f.host.waits(), false)
  const other = Promise.withResolvers()
  globalThis.fetch = () => other.promise
  const u = new Uint32Array([(4 << 8) | 24, 7, 1, 'j'.charCodeAt(0), ...f.need(7)])
  f.host.run(u.buffer, 0, u.length, 0, 0)
  f.arrive()
  await settle()
  assert.equal(f.host.waits(), true)
  assert.deepEqual(f.delivered, [])
  other.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })
  await settle()
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.delivered, [7])
  assert.deepEqual(f.errors, [])
})

test('a picture that needs a late picture of the same frame starts it', async () => {
  const f = shower('k')
  f.run(create(3, 1, { label: 't', size: [2, 2] }))
  globalThis.fetch = async () => ({ ok: false, status: 404 })
  f.run([(8 << 8) | 26, 7, 3, 0, 0, 0, 1, 'k'.charCodeAt(0)], f.need(7), f.show)
  assert.equal(f.host.waits(), true)
  await settle(); await settle()
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.delivered, [7]) // 0: a bad picture.
})

test('the other pipeline draws, with no wait, until the best one is compiled', async () => {
  const f = drawer()
  const use = [(2 << 8) | 6, 9, (3 << 8) | 27, 4, 5, (1 << 8) | 7]
  const loaded = f.host.load(() => f.run(f.pass, f.pipeline(4, 'best'), f.pipeline(5, 'other'), use))
  await settle()
  assert.equal(f.waiting.length, 1)
  f.waiting[0]()
  await loaded
  const rest = f.host.finish()
  f.run(use)
  assert.equal(f.host.waits(), false)
  await settle()
  f.waiting[1]()
  await rest
  f.run(use)
  assert.deepEqual(f.used, ['other', 'other', 'best'])
  assert.deepEqual(f.errors, [])
})

test('a frame waits for a pipeline that it only names', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'later'), f.pipeline(5, 'other')))
  f.run([(2 << 8) | 29, 4])
  assert.equal(f.host.waits(), true)
  await settle()
  assert.equal(f.waiting.length, 1)
  f.waiting[0]()
  await settle()
  assert.equal(f.host.waits(), false)
  assert.deepEqual(f.errors, [])
})

test('the game can wait for a pipeline while its frames go on', async () => {
  const f = drawer()
  const compiled = (id, of) => [(3 << 8) | 36, id, of]
  await f.host.load(() => f.run(f.pass, f.pipeline(2, 'later'), f.pipeline(3, 'other')))
  f.run([(2 << 8) | 28, 0], compiled(10, 2), compiled(11, 2))
  assert.equal(f.host.waits(), false)
  assert.equal(f.waiting.length, 1, 'it compiles now, one time, also during play')
  await settle()
  assert.deepEqual([f.delivered.length, f.host.loads()], [0, true], 'no answer yet, and a capture waits')
  f.waiting[0]()
  await settle(); await settle()
  assert.deepEqual(f.delivered, [10, 11])
  f.run(f.use(2))
  assert.deepEqual([f.used, f.host.waits(), f.host.loads()], [['later'], false, false])
  f.run(compiled(12, 2))
  assert.equal(f.delivered.length, 2, 'never in the call from the game')
  await settle()
  assert.deepEqual(f.delivered, [10, 11, 12])
  // A new game gets no answer of the old one.
  f.run(compiled(13, 3))
  f.host.reset()
  f.waiting[1]()
  await settle(); await settle()
  assert.equal(f.delivered.length, 3)
  assert.deepEqual(f.errors, [])
})

test('no pipeline of the rest starts during play, but a full finish compiles them all', async () => {
  const f = drawer()
  await f.host.load(() => f.run(f.pass, f.pipeline(4, 'a'), f.pipeline(5, 'b'), f.pipeline(6, 'c')))
  const rest = f.host.finish(true)
  f.run([(2 << 8) | 28, 0])
  f.waiting[0]()
  await settle()
  assert.equal(f.waiting.length, 1)
  f.run([(2 << 8) | 28, 1])
  await settle()
  assert.equal(f.waiting.length, 2)
  f.run([(2 << 8) | 28, 0])
  f.waiting[1]()
  await settle()
  const all = f.host.finish()
  await settle()
  assert.equal(f.waiting.length, 3)
  f.waiting[2]()
  await all
  f.run([(2 << 8) | 28, 1])
  await rest
  assert.deepEqual(f.errors, [])
})

test('a frame that loads a picture waits for it, at the size of its texture', async () => {
  const log = [], file = Promise.withResolvers()
  globalThis.fetch = () => file.promise
  let open = 0
  globalThis.createImageBitmap = async (_, how) => { open++; return { width: how.resizeWidth ?? 4, height: how.resizeHeight ?? 4, close: () => open-- } }
  const device = {
    pushErrorScope() {}, popErrorScope: async () => null,
    createTexture: ({ size }) => ({ width: size.width, height: size.height }),
    createCommandEncoder: () => ({ finish() {} }),
    queue: { submit() {}, copyExternalImageToTexture: ({ source }, { origin }, size) => log.push([source.width, origin[2], ...size]) },
  }
  const errors = []
  const host = createDecoder(device, null, (e) => errors.push(e), () => {}, { timing: false })
  const name = new TextEncoder().encode('wall.png')
  const load = (texture, layer) => [((4 + 2) << 8) | 25, texture, layer, name.length, ...new Uint32Array(name.buffer)]
  const words = new Uint32Array([create(2, 1, { size: { width: 4, height: 4 } }), load(2, 1), create(3, 1, { size: { width: 8, height: 8 } }), load(3, 0)].flat())
  host.run(words.buffer, 0, words.length, 0, 0)
  assert.equal(host.waits(), true)
  assert.deepEqual(log, [])
  file.resolve({ ok: true, blob: async () => ({}) })
  await settle()
  assert.equal(host.waits(), false)
  assert.deepEqual(errors, [])
  assert.deepEqual(log, [[4, 1, 4, 4], [8, 0, 8, 8]])
  assert.equal(open, 0, 'no decoded picture stays in the page')
})

test('a late picture does not stop the game, takes a part of each frame, and leaves no copy', async () => {
  const log = [], answers = [], errors = [], frames = []
  let open = 0, asked = 0
  globalThis.requestAnimationFrame = (f) => frames.push(f)
  globalThis.fetch = async (path) => { asked++; return path === 'assets/no.png' ? { ok: false, status: 404 } : { ok: true, blob: async () => ({}) } }
  globalThis.createImageBitmap = async (_, how) => { open++; return { width: how.resizeWidth ?? 4, height: how.resizeHeight ?? 4, close: () => open-- } }
  const device = {
    pushErrorScope() {}, popErrorScope: async () => null,
    createTexture: ({ size }) => ({ width: size.width, height: size.height, destroy() {} }),
    createCommandEncoder: () => ({ finish() {}, copyTextureToTexture: (_, { origin }, size) => log.push(['all', origin[2], ...size]) }),
    queue: { submit() {}, copyExternalImageToTexture: ({ origin: from }, { origin }, size) => log.push([from[1], ...origin.slice(1), ...size]) },
  }
  const host = createDecoder(device, null, (e) => errors.push(e), (id, b) => answers.push([id, new Uint32Array(b)[0]]), { timing: false })
  const name = (word) => { const b = new TextEncoder().encode(word.padEnd(8, ' ').trim()); const w = new Uint32Array(2); new Uint8Array(w.buffer).set(b); return [b.length, ...w] }
  const late = (id, texture, layer, word) => [(9 << 8) | 26, id, texture, layer, 0, 0, ...name(word)]
  const run = (...c) => { const u = new Uint32Array(c.flat()); host.run(u.buffer, 0, u.length, 0, 0) }
  const next = async () => { await settle(); for (const f of frames.splice(0)) f(); await settle(); await settle() }
  host.limit()
  run(create(2, 1, { label: 'large', size: { width: 2048, height: 1024 } }), late(10, 2, 3, 'wall.png'), late(11, 2, 4, 'wall.png'))
  assert.equal(host.waits(), false)
  assert.equal(host.loads(), true)
  assert.equal(asked, 0, 'no download starts in the frame that asks')
  await next()
  assert.equal(asked, 1, 'one download starts in each frame')
  assert.deepEqual(log, [[0, 0, 2048, 512]]) // Not in the texture of the game yet: it would show a half picture.
  assert.equal(open, 1)
  await next()
  assert.deepEqual(log.slice(1), [[512, 512, 2048, 512], ['all', 3, 2048, 1024]])
  assert.deepEqual(answers, [[10, 1]])
  await next(); await next()
  assert.equal(log.length, 6)
  assert.deepEqual(answers, [[10, 1], [11, 1]])
  assert.equal(asked, 2, 'the page keeps no file')
  run(late(12, 2, 0, 'no.png'))
  await next()
  assert.deepEqual(answers[2], [12, 0])
  assert.match(errors.join(), /no.png: status 404/)
  // The game frees the texture before the picture is there.
  await next()
  run(late(13, 2, 0, 'wall.png'), [(2 << 8) | 2, 2])
  await next()
  assert.equal(asked, 3, 'a picture that nobody needs is no download')
  assert.equal(log.length, 6)
  assert.deepEqual(answers[3], [13, 0])
  assert.equal(open, 0)
  assert.equal(host.loads(), false)
  // A download of the old run that never ends does not hold the pictures of the new run back.
  const { fetch } = globalThis
  globalThis.fetch = () => new Promise(() => {})
  run(create(3, 1, { label: 'old', size: { width: 1024, height: 1024 } }), late(14, 3, 0, 'wall.png'))
  await next()
  globalThis.fetch = fetch
  host.reset()
  await next()
  run(create(2, 1, { label: 'new', size: { width: 1024, height: 1024 } }), late(15, 2, 1, 'wall.png'))
  await next()
  assert.deepEqual(answers.slice(4), [[15, 1]])
  assert.deepEqual(log.slice(6), [[0, 0, 1, 1024, 1024]])
})

test('a large picture gives its rows when the game asks, and a closed or bad one leaves nothing', async () => {
  const log = [], answers = [], errors = [], frames = []
  let open = 0, asked = 0
  globalThis.requestAnimationFrame = (f) => frames.push(f)
  globalThis.fetch = async (path) => {
    asked++
    if (path === 'assets/late.png') return new Promise(() => {})
    return path === 'assets/no.png' ? { ok: false, status: 404 } : { ok: true, blob: async () => ({ bad: path === 'assets/bad.png' }) }
  }
  globalThis.createImageBitmap = async (file, how) => {
    if (file.bad) throw Error('no picture')
    open++
    return { width: how.resizeWidth ?? 4, height: how.resizeHeight ?? 4, close: () => open-- }
  }
  const device = {
    pushErrorScope() {}, popErrorScope: async () => null,
    createTexture: ({ size }) => ({ width: size.width, height: size.height, destroy() {} }),
    createCommandEncoder: () => ({ finish() {}, copyBufferToTexture: (from, to, size) => log.push(['blocks', from.offset, from.bytesPerRow, to.mipLevel, ...size]) }),
    createBuffer: () => ({ destroy() {} }),
    queue: { submit() {}, copyExternalImageToTexture: ({ origin: from }, { origin }, size) => log.push([from[1], origin?.[1] ?? 0, ...size]) },
  }
  const host = createDecoder(device, null, (e) => errors.push(e), (id, b) => answers.push([id, new Uint32Array(b)[0]]), { timing: false })
  const name = (word) => { const w = new Uint32Array(2); new Uint8Array(w.buffer).set(new TextEncoder().encode(word)); return [word.length, ...w] }
  const picture = (id, word) => [(9 << 8) | 32, id, 1024, 640, 2, 256, ...name(word)]
  const more = (id, of) => [(3 << 8) | 33, id, of], close = (of) => [(2 << 8) | 34, of]
  const run = (...c) => { const u = new Uint32Array(c.flat()); host.run(u.buffer, 0, u.length, 0, 0) }
  const next = async () => { await settle(); for (const f of frames.splice(0)) f(); await settle(); await settle() }
  host.limit()

  run(create(2, 1, { label: 'strip', size: { width: 1024, height: 256 } }), picture(10, 'wall.png'), picture(20, 'wall.png'))
  await next()
  assert.deepEqual([log, answers, open], [[[0, 0, 1024, 256]], [[10, 1]], 1])
  await next()
  assert.equal(log.length, 1, 'the next rows wait for the game')
  assert.equal(open, 1, 'the second picture waits for the end of the first')
  run(more(11, 10)); await next()
  run(more(12, 10)); await next()
  assert.deepEqual(log.slice(1, 3), [[256, 0, 1024, 256], [512, 0, 1024, 128]])
  assert.deepEqual(answers.slice(1, 3), [[11, 1], [12, 1]])
  // It closed itself, so the second one is there now. The game closes that one in the middle.
  await next()
  assert.deepEqual(answers[3], [20, 1])
  run(more(21, 20), close(20)); await next(); await next()
  assert.deepEqual([answers.length, open, host.loads()], [4, 0, false], 'no answer after the close, and no picture')
  run(more(22, 20), close(20)); await next()
  assert.equal(answers.length, 4)

  // A bad file, and one that is not there: both answer 0, and the line goes on.
  run(picture(30, 'bad.png'), picture(40, 'no.png'), picture(50, 'wall.png'))
  for (let i = 0; i < 5; i++) await next()
  assert.deepEqual(answers.slice(4), [[30, 0], [40, 0], [50, 1]])
  assert.match(errors.join(), /bad.png: no picture.*no.png: status 404/)
  // A download that never ends holds the next picture back only until the game closes it.
  run(close(50), picture(60, 'late.png'), picture(70, 'wall.png'))
  for (let i = 0; i < 3; i++) await next()
  assert.equal(answers.length, 7)
  run(close(60)); await next()
  assert.deepEqual(answers.slice(7), [[70, 1]])
  // A new run frees what was open. A picture that is closed before its turn is no download.
  const before = asked
  run(picture(80, 'wall.png'), close(80)); await next(); await next()
  assert.equal(asked, before)
  host.reset(); await next()
  assert.equal(open, 0)

  run(create(2, 1, { label: 'large', size: { width: 1024, height: 640 } }), create(3, 0, { label: 'blocks', size: 4, usage: 4 }), [(8 << 8) | 35, 3, 512, 4096, 2, 1, 512, 320])
  assert.deepEqual(log.at(-1), ['blocks', 512, 4096, 1, 512, 320])
})

test('with helpers the page compiles a pipeline after its worker, and `finish` ends the helpers', async () => {
  const told = [], done = {}
  let ends = 0
  const helpers = { learn: (id, method) => told.push(method), start: (_, json) => { const { label } = JSON.parse(json); const p = new Promise((r) => { done[label] = r }); return () => p }, close: () => {}, end: () => { ends++ } }
  const f = drawer({ helpers })
  const loaded = f.host.load(() => f.run(f.pass, f.pipeline(2, 'a'), f.pipeline(3, 'later'), f.use(2)))
  await settle()
  assert.deepEqual([told, Object.keys(done), f.waiting.length], [['computePass', 'createRenderPipeline', 'createRenderPipeline'], ['a', 'later'], 0])
  done.a()
  await settle()
  f.waiting[0]()
  await loaded
  assert.deepEqual([f.used, ends], [['a'], 0])
  const rest = f.host.finish()
  done.later()
  await settle()
  f.waiting[1]()
  await rest
  assert.equal(ends, 1)
})

test('a reset ends the helpers, and a late answer compiles nothing', async () => {
  let done, ends = 0
  const helpers = { learn() {}, start: () => () => new Promise((r) => { done = r }), close() {}, end: () => { ends++ } }
  const f = drawer({ helpers })
  const loaded = f.host.load(() => { f.host.reset(); f.run(f.pass, f.pipeline(2, 'old'), f.use(2)) })
  await settle()
  assert.equal(ends, 0) // The reset of the start itself.
  f.host.reset()
  assert.equal(ends, 1)
  done()
  await loaded
  assert.deepEqual([f.waiting.length, f.errors], [0, []])
})

test('with `oneByOne`, a reset during a compile starts no pipeline of the old game', async () => {
  const f = drawer({ oneByOne: true })
  const loaded = f.host.load(() => f.run(f.pass, f.pipeline(2, 'a'), f.pipeline(3, 'b'), f.use(2), f.use(3)))
  await settle()
  assert.equal(f.waiting.length, 1)
  f.host.reset()
  f.waiting[0]()
  await settle()
  assert.deepEqual([f.waiting.length, f.errors], [1, []])
  await loaded.catch(() => {})
})

test('a game that stops says why, also while the page still loads, and no command number stands before the text', () => {
  const reason = 'r3d: this scene has a skin'
  const bytes = new TextEncoder().encode(reason), data = new Uint32Array(Math.ceil(bytes.length / 4))
  new Uint8Array(data.buffer).set(bytes)
  const stop = [((2 + data.length) << 8) | 31, bytes.length, ...data]
  assert.throws(() => fixture().run(buffer, stop), { message: reason })
  const f = maker({ timing: false })
  f.host.load(() => { assert.throws(() => f.run(stop), { message: reason }) })
  // The tools without a GPU hear it too.
  const words = new Uint32Array([(1 << 8) | 28, ...stop])
  assert.throws(() => noGpu(words.buffer, 0, words.length), { message: reason })
})
