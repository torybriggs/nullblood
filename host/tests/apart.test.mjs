// node --test host/tests/apart.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { setImmediate as settle } from 'node:timers/promises'
import { compilesApart, createHelpers, createMark } from '../apart.js'

const running = []
test.afterEach(() => { for (const h of running.splice(0)) h.end() })

/** Workers that keep what they get. `answer(i, n)` ends job `n` of worker `i`, or its last job. */
function fixture(count) {
  const workers = []
  globalThis.Worker = class {
    got = []
    constructor(url) { assert.match(`${url}`, /compiler\.js$/); workers.push(this) }
    postMessage(m) { this.got.push(m) }
    terminate() { this.gone = true }
  }
  const helpers = createHelpers({ requiredFeatures: [] }, count)
  const answer = (i, n = -1, ms = 1) => workers[i].onmessage({ data: { job: workers[i].got.filter((m) => m.job).at(n).job, ms, draw: 0.6, bad: i === 1 } })
  running.push(helpers)
  return { helpers, workers, answer }
}
const ended = async (wait) => { let is = false; wait().then(() => { is = true }); await settle(); return is }

test('a worker gets the pipeline with each part that it names, also the parts of a part', () => {
  const { helpers, workers } = fixture(1)
  helpers.learn(2, 'createBindGroupLayout', '{"entries":[]}')
  helpers.learn(3, 'createPipelineLayout', '{"bindGroupLayouts":[{"$":2}]}')
  helpers.learn(4, 'createShaderModule', '{"code":"x"}')
  helpers.learn(5, 'createShaderModule', '{"code":"other"}')
  helpers.learn(6, 'createTexture', '{}')
  helpers.start('createRenderPipeline', '{"layout":{"$":3},"vertex":{"module":{"$":4}}}')
  assert.deepEqual(workers[0].got[0], { wish: { requiredFeatures: [] } })
  assert.deepEqual(Object.keys(workers[0].got[1].texts), ['2', '3', '4'])
})

test('each worker gets six pipelines in advance, and a worker that answers gets the next one', async () => {
  const { helpers, workers, answer } = fixture(2)
  const waits = Array.from({ length: 13 }, (_, label) => helpers.start('createRenderPipeline', JSON.stringify({ label })))
  assert.deepEqual(workers.map((w) => w.got.length), [7, 7])
  answer(1, 0)
  assert.match(workers[1].got.at(-1).json, /12/)
  assert.deepEqual([await ended(waits[0]), await ended(waits[1]), await ended(waits[12])], [false, true, false])
})

test('after a fault or the end, no pipeline waits and no worker lives', async () => {
  for (const stop of [(f) => f.workers[0].onerror(), (f) => f.helpers.end()]) {
    const f = fixture(1)
    const waits = [f.helpers.start('createRenderPipeline', '{}'), f.helpers.start('createRenderPipeline', '{}')]
    stop(f)
    assert.deepEqual([await ended(waits[0]), await ended(waits[1])], [true, true])
    assert.ok(f.workers[0].gone)
    assert.equal(f.helpers.start('createRenderPipeline', '{}'), undefined)
  }
})

test('after `close` a worker frees its device when it has no more work', () => {
  const { helpers, workers, answer } = fixture(2)
  helpers.start('createRenderPipeline', '{}')
  helpers.close()
  assert.deepEqual(workers.map((w) => w.got.at(-1).end), [undefined, true])
  answer(0)
  assert.equal(workers[0].got.at(-1).end, true)
  assert.equal(helpers.start('createRenderPipeline', '{}'), undefined)
})

test('the record of a visit has the workers, the pipelines and the compile time of all workers, also after the end', () => {
  const { helpers, answer } = fixture(2)
  for (let i = 0; i < 3; i++) helpers.start('createRenderPipeline', '{}')
  answer(0, 0, 900.4)
  answer(1, 0, 300.3)
  helpers.end()
  assert.deepEqual(helpers.report(), { workers: 2, given: 3, done: 2, ms: 1201, draw: 1, bad: 1 })
})

test('with no workers there are no helpers, so the page compiles by itself', () => {
  globalThis.Worker = class { constructor() { throw Error('no workers here') } }
  assert.equal(createHelpers({}, 4), undefined)
})

const BITS = { GPUBufferUsage: { VERTEX: 32, UNIFORM: 64, STORAGE: 128 }, GPUTextureUsage: { TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 } }

/** Runs `compiler.js` as a worker of a browser with this `gpu`. `whole` gets the answers with all that they have. */
async function compiler(gpu, ...messages) { return (await whole(gpu, ...messages)).map((m) => m.job ?? m) }
async function whole(gpu, ...messages) {
  const answers = [], world = { ...BITS, setTimeout, clearTimeout, navigator: { gpu }, postMessage: (m) => answers.push(m), close: () => answers.push('closed'), performance, Promise, JSON, Map }
  runInNewContext(readFileSync(new URL('../compiler.js', import.meta.url), 'utf8'), world)
  for (const data of [{ wish: {} }, ...messages]) world.onmessage({ data })
  await settle()
  return answers
}
const job = { job: 1, method: 'createRenderPipeline', json: '{"layout":{"$":3},"vertex":{"module":{"$":4}}}', texts: { 3: ['createPipelineLayout', '{"bindGroupLayouts":[]}'], 4: ['createShaderModule', '{"code":"x"}'] } }

test('a worker answers each job, also with no GPU, with no device and with a bad shader', async () => {
  const gives = (device) => ({ requestAdapter: async () => ({ requestDevice: device }) })
  for (const gpu of [undefined, { requestAdapter: async () => null }, gives(async () => { throw Error('no device') }), gives(async () => ({ createShaderModule() { throw Error('bad') }, destroy() {} }))]) {
    assert.deepEqual(await compiler(gpu, job, { end: true }), [1, 'closed'])
  }
})

test('a worker asks a second time for the GPU: Chrome on Linux gives nothing directly after its start', async () => {
  let asked = 0
  const device = { createShaderModule: () => 'S', createPipelineLayout: () => 'L', createRenderPipelineAsync: async () => { asked += 10 }, destroy() {} }
  await compiler({ requestAdapter: async () => ++asked === 1 ? null : { requestDevice: async () => device } }, job, { end: true })
  assert.equal(asked, 12)
})

test('a worker makes each part one time, compiles the pipeline and destroys its device', async () => {
  const log = []
  const device = { createShaderModule: () => { log.push('shader'); return 'S' }, createPipelineLayout: () => { log.push('layout'); return 'L' }, createRenderPipelineAsync: async (d) => { log.push(JSON.stringify(d)) }, destroy: () => log.push('destroy') }
  await compiler({ requestAdapter: async () => ({ requestDevice: async () => device }) }, job, { ...job, job: 2 }, { end: true })
  const whole = '{"layout":"L","vertex":{"module":"S"}}'
  assert.deepEqual(log, ['layout', 'shader', whole, whole, 'destroy'])
})

/** A GPU that writes down what a worker draws. `more` replaces methods. */
function drawer(more = {}) {
  const log = [], note = (name, gives) => (...a) => { log.push([name, ...JSON.parse(JSON.stringify(a))]); return gives }
  const pass = Object.fromEntries(['setPipeline', 'setBindGroup', 'setVertexBuffer', 'draw', 'end'].map((n) => [n, note(n)]))
  const device = {
    createShaderModule: () => 'S', createPipelineLayout: () => 'L', createBindGroupLayout: () => 'G', createRenderPipelineAsync: async () => 'P', createComputePipelineAsync: async () => 'C',
    createBuffer: (d) => `buffer ${d.usage}`, createSampler: (d) => `sampler ${d.compare ?? ''}`, createBindGroup: (d) => d,
    createTexture: (d) => ({ createView: (v) => `${d.format} ${d.usage} ${d.size[2]} ${d.sampleCount} ${v.dimension}` }),
    createCommandEncoder: () => ({ beginRenderPass: (d) => { log.push(['pass', d]); return pass }, finish: () => 'commands' }),
    queue: { submit: note('submit'), onSubmittedWorkDone: async () => {} }, pushErrorScope: note('push'), popErrorScope: async () => { log.push(['pop']); return null }, destroy() {}, ...more,
  }
  return { log, gpu: { requestAdapter: async () => ({ requestDevice: async () => device }) } }
}
const slots = [
  { binding: 0, buffer: { type: 'uniform', hasDynamicOffset: true } }, { binding: 1, buffer: { type: 'read-only-storage' } }, { binding: 2, sampler: { type: 'comparison' } },
  { binding: 3, texture: { sampleType: 'depth', viewDimension: 'cube' } }, { binding: 4, texture: { sampleType: 'float', viewDimension: '2d', multisampled: true } },
  { binding: 6, storageTexture: { format: 'rgba16float', viewDimension: '3d' } },
]
const full = {
  job: 1, method: 'createRenderPipeline', texts: { ...job.texts, 3: ['createPipelineLayout', '{"bindGroupLayouts":[{"$":5}]}'], 5: ['createBindGroupLayout', JSON.stringify({ entries: slots })] },
  json: JSON.stringify({ layout: { $: 3 }, vertex: { module: { $: 4 }, buffers: [{ arrayStride: 4 }] }, fragment: { targets: [{ format: 'rg11b10ufloat' }] }, depthStencil: { format: 'depth24plus-stencil8' }, multisample: { count: 4 } }),
}

test('a worker draws nothing one time with a render pipeline, with a dummy for each slot, so that Safari makes its code', async () => {
  const { gpu, log } = drawer()
  const [answer] = await whole(gpu, full)
  assert.deepEqual([answer.job, answer.bad], [1, false])
  assert.deepEqual(log.map(([name]) => name), ['push', 'pass', 'setPipeline', 'setBindGroup', 'setVertexBuffer', 'draw', 'end', 'submit', 'pop'])
  assert.deepEqual(log.find(([name]) => name === 'draw'), ['draw', 0])
  const [, , group, offsets] = log.find(([name]) => name === 'setBindGroup')
  assert.deepEqual(group.entries.map((e) => [e.binding, e.resource.buffer ?? e.resource]), [
    [0, 'buffer 64'], [1, 'buffer 128'], [2, 'sampler less'], [3, 'depth32float 4 6 1 cube'], [4, 'rgba8unorm 20 1 4 2d'], [6, 'rgba16float 8 1 1 3d'],
  ])
  assert.deepEqual(offsets, [0])
  const pass = log[1][1]
  assert.deepEqual([pass.colorAttachments[0].view, pass.depthStencilAttachment.view, pass.depthStencilAttachment.stencilLoadOp], ['rg11b10ufloat 16 1 4 2d', 'depth24plus-stencil8 16 1 4 2d', 'clear'])
})

test('a worker draws nothing with a compute pipeline: Safari makes its code at once', async () => {
  const { gpu, log } = drawer()
  const [answer] = await whole(gpu, { ...full, method: 'createComputePipeline' })
  assert.deepEqual([answer.job, answer.bad, log], [1, false, []])
})

test('an empty draw that fails is counted, closes its error scope, and the next pipeline still compiles', async () => {
  const faults = [{ createTexture() { throw Error('no such format') } }, { popErrorScope: async () => ({ message: 'not valid' }) }, { popErrorScope: async () => { throw Error('lost') } }, { pushErrorScope() { throw Error('old browser') } }]
  for (const fault of faults) {
    const { gpu, log } = drawer(fault)
    assert.deepEqual((await whole(gpu, full, { ...full, job: 2 })).map((a) => [a.job, a.bad]), [[1, true], [2, true]])
    if (fault.createTexture) assert.deepEqual(log.map(([name]) => name), ['push', 'pop', 'push', 'pop'])
  }
})

test('an empty draw that does not end stops after 2 s, and the worker goes on with no more draws', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { gpu, log } = drawer({ queue: { submit() {}, onSubmittedWorkDone: () => new Promise(() => {}) } })
  const answers = await whole(gpu, full, { ...full, job: 2 })
  assert.deepEqual(answers, [])
  t.mock.timers.tick(2000)
  await settle()
  assert.deepEqual(answers.map((a) => [a.job, a.bad]), [[1, true], [2, false]])
  assert.equal(log.filter(([name]) => name === 'draw').length, 1)
})

test('a draw that ends in time does not stop the draws that come later', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { gpu, log } = drawer()
  const world = { ...BITS, setTimeout, clearTimeout, navigator: { gpu }, postMessage() {}, close() {}, performance, Promise, JSON, Map }
  runInNewContext(readFileSync(new URL('../compiler.js', import.meta.url), 'utf8'), world)
  world.onmessage({ data: { wish: {} } })
  world.onmessage({ data: full })
  await settle()
  t.mock.timers.tick(5000)
  world.onmessage({ data: { ...full, job: 2 } })
  await settle()
  assert.equal(log.filter(([name]) => name === 'draw').length, 2)
})

test('the worker file of an older build gives no draws, and the record stays a number', () => {
  const { helpers, workers } = fixture(1)
  helpers.start('createRenderPipeline', '{}')
  workers[0].onmessage({ data: { job: 1, ms: 3 } })
  assert.deepEqual([helpers.report().draw, helpers.report().bad], [0, 0])
})

test('workers that stop answering hold all pipelines for 5 s together, and each answer starts the time again', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { helpers, workers, answer } = fixture(1)
  const waits = [1, 2, 3].map(() => helpers.start('createRenderPipeline', '{}'))
  t.mock.timers.tick(4500)
  answer(0, 0)
  t.mock.timers.tick(4500)
  assert.deepEqual([await ended(waits[0]), await ended(waits[1]), workers[0].gone], [true, false, undefined])
  t.mock.timers.tick(500)
  assert.deepEqual([await ended(waits[1]), await ended(waits[2]), workers[0].gone], [true, true, true])
})

test('only Safari compiles in workers, and the address can change it', () => {
  assert.equal(compilesApart('Apple Computer, Inc.', null), true)
  assert.equal(compilesApart('Google Inc.', null), false)
  assert.equal(compilesApart('Apple Computer, Inc.', 'all'), false)
  assert.equal(compilesApart('Google Inc.', 'apart'), true)
})

test('a start with the same build, quality and browser in one day needs no workers', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 })
  const map = new Map(), storage = () => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) })
  const mark = (what) => createMark('slumberfell', what, storage)
  assert.equal(mark('a1 1 Safari 26').known(), false)
  mark('a1 1 Safari 26').keep()
  assert.equal(mark('a1 1 Safari 26').known(), true)
  assert.equal(mark('a2 1 Safari 26').known(), false)
  assert.equal(mark('a1 2 Safari 26').known(), false)
  t.mock.timers.tick(24 * 60 * 60 * 1000)
  assert.equal(mark('a1 1 Safari 26').known(), false)
  map.set('nullblood/slumberfell.shaders', 'nonsense')
  assert.equal(mark('a1 1 Safari 26').known(), false)
})

test('a browser that refuses the storage starts the workers each time', () => {
  const mark = createMark('slumberfell', 'x', () => { throw Error('refused') })
  mark.keep()
  assert.equal(mark.known(), false)
})
