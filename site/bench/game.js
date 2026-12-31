// Runs one real game page in a frame and measures it from outside. It does not change the game files.

import { createCalibration } from './calibration.js'
import { note, remember, trackMemory } from './memory.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function percentiles(list) {
  const s = list.toSorted((a, b) => a - b)
  const at = (p) => round(s[Math.min(s.length - 1, Math.floor(s.length * p))])
  return s.length ? { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: round(s.at(-1)), n: s.length } : undefined
}
/** Runs a worker file until its first answer. */
export async function inWorker(file, message) {
  const worker = new Worker(file, { type: 'module' })
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data))
      worker.onerror = (e) => reject(Error(e.message || 'the worker did not start'))
      worker.postMessage(message)
    })
  } finally { worker.terminate() }
}
export const round = (x) => Math.round(x * 1000) / 1000

/**
 * Times the start of a game from inside its device. An error scope that ends right after the creation of an object
 * resolves when the GPU process has made it. So each object gets the time since the previous answer or its own call.
 */
function timeObjects(win, marks, slow) {
  const { prototype } = win.GPUDevice
  let made, answered = 0
  for (const method of ['createShaderModule', 'createRenderPipeline', 'createComputePipeline']) {
    const real = prototype[method]
    prototype[method] = function (desc) {
      const from = win.performance.now()
      const object = real.call(this, desc)
      made = { method: method.slice(6), label: desc.label ?? '', from }
      return object
    }
  }
  // The host makes the pipelines of the start at the same time. Each time is from the call to the answer, so they overlap.
  for (const method of ['createRenderPipelineAsync', 'createComputePipelineAsync']) {
    const real = prototype[method]
    prototype[method] = async function (desc) {
      const from = win.performance.now()
      const pipeline = await real.call(this, desc)
      const now = win.performance.now()
      slow.push({ method: method.slice(6), label: desc.label ?? '', ms: round(now - from) })
      marks.objectsMs = round(now)
      return pipeline
    }
  }
  const pop = prototype.popErrorScope
  prototype.popErrorScope = function () {
    const answer = pop.call(this)
    const mine = made
    made = undefined
    if (mine) {
      answer.then(() => {
        const now = win.performance.now()
        slow.push({ method: mine.method, label: mine.label, ms: round(now - Math.max(mine.from, answered)) })
        answered = now
        marks.objectsMs = round(now)
      }, () => {})
    }
    return answer
  }
}

let tellLost = () => {}
/** Fails when the running game loses its GPU device, so its step ends at once and the record says why. A game that ends loses nothing. */
export const lostDevice = () => new Promise((_, reject) => { tellLost = reject })

/** Counts the pictures that go to the GPU. `after` counts those after the last time that the page waited for all of them. */
function countPictures(win) {
  const count = { sent: 0, after: 0 }, { prototype } = win.GPUQueue, { submit, onSubmittedWorkDone } = prototype
  prototype.submit = function (list) { count.sent++; count.after++; return submit.call(this, list) }
  prototype.onSubmittedWorkDone = function () {
    const { sent } = count, answer = onSubmittedWorkDone.call(this)
    answer.then(() => { count.after = count.sent - sent }, () => {})
    return answer
  }
  return count
}

/**
 * Opens a game. `prepare(win)` runs before the code of the game.
 * It has one more try, because a new build can replace the files during a load.
 */
export async function openGame(name, query, prepare) {
  try { return await openOnce(name, query, prepare) } catch (e) {
    await sleep(3000)
    const session = await openOnce(name, query, prepare)
    session.load.retry = e.message
    return session
  }
}

/** Opens `/<name>/?<query>`. `close` frees the GPU device, because a phone has little memory. */
async function openOnce(name, query, prepare) {
  const from = performance.now()
  const frame = document.createElement('iframe')
  const loaded = new Promise((resolve) => { frame.onload = resolve })
  frame.src = `/${name}/index.html?${query}`
  document.body.append(frame)
  const messages = []
  const logs = []
  const devices = []
  const marks = {} // ms since the start of the game page.
  const objects = []
  const sounds = []
  let memory, closing = false
  /**
   * The game leaves first. It would draw one more frame with things that are gone, and its last record would call that a fault of the game.
   * Then all that it made goes away. The browser would free some of it only when it collects the old page.
   */
  const close = async () => {
    note(`${name}?${query}: close`)
    closing = true
    const win = frame.contentWindow
    if (win?.nullblood) remember(win.nullblood)
    // A frame that is only removed can keep the document alive.
    const empty = new Promise((resolve) => { frame.onload = resolve; setTimeout(resolve, 500) })
    frame.src = 'about:blank'
    await empty
    for (const sound of sounds) sound.close().catch(() => {})
    memory?.free()
    for (const device of devices.splice(0)) device.destroy()
    frame.remove()
  }
  try {
    // Hooks go in before the game asks for a device, so no shader message is lost.
    let win
    for (;;) {
      win = frame.contentWindow
      if (win.location.href !== 'about:blank' && win.document.documentElement) break
      await sleep(1)
    }
    prepare?.(win)
    for (const type of ['warn', 'error']) {
      const old = win.console[type].bind(win.console)
      win.console[type] = (...all) => { if (messages.length < 60) messages.push(`${type}: ${all.join(' ')}`.slice(0, 600)); old(...all) }
    }
    const log = win.console.log.bind(win.console)
    win.console.log = (...all) => { logs.push(`log: ${all.join(' ')}`.slice(0, 600)); if (logs.length > 10) logs.shift(); log(...all) }
    win.addEventListener('error', (e) => messages.push(`error: ${e.message}`))
    win.addEventListener('unhandledrejection', (e) => messages.push(`error: ${e.reason?.message ?? e.reason}`))
    // The game sends its own records too. The mark keeps them apart from real play.
    const beacon = win.navigator.sendBeacon.bind(win.navigator)
    win.navigator.sendBeacon = (url, body) => beacon(url, JSON.stringify({ ...JSON.parse(body), bench: true }))
    if (win.AudioContext) {
      const { AudioContext } = win
      win.AudioContext = class extends AudioContext { constructor(...all) { super(...all); sounds.push(this) } }
    }
    if (win.GPUAdapter) {
      memory = trackMemory(win)
      timeObjects(win, marks, objects)
      const pictures = countPictures(win)
      const request = win.GPUAdapter.prototype.requestDevice
      win.GPUAdapter.prototype.requestDevice = async function (...all) {
        marks.adapterMs = round(win.performance.now())
        const device = await request.apply(this, all)
        devices.push(device)
        device.addEventListener('uncapturederror', ({ error }) => { if (messages.length < 60) messages.push(`uncaptured ${error.constructor.name}: ${error.message}`.slice(0, 600)) })
        device.lost.then(({ reason, message }) => {
          if (closing) return
          const lost = { reason, message, atMs: round(win.performance.now()), ticks: win.nullblood?.perf().ticks, pictures: pictures.sent, notWaitedFor: pictures.after }
          tellLost(Object.assign(Error(`the GPU device is lost: ${JSON.stringify(lost)}`), { lost, messages: messages.slice() }))
        })
        marks.deviceMs = round(win.performance.now())
        return device
      }
    }
    note(`${name}?${query}: load`)
    await loaded
    if (!win.ready) throw Error('main.js did not start')
    await win.ready
    const readyMs = performance.now() - from
    const { nullblood } = win
    await new Promise((resolve) => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)))
    await nullblood.idle()
    note(`${name}?${query}: play`)
    const file = win.performance.getEntriesByType('resource').find((r) => r.name.endsWith('game.wasm'))
    return {
      win, nullblood, close, device: devices[0], memory: () => memory.now(), messages: () => messages.slice(),
      load: {
        ...marks, loadMs: nullblood.perf().loadMs, objects: objects.length, objectsTotalMs: round(objects.reduce((sum, o) => sum + o.ms, 0)),
        slowest: objects.toSorted((a, b) => b.ms - a.ms).slice(0, 8), readyMs: round(readyMs), firstFrameMs: round(performance.now() - from), wasmDownloadMs: file && round(file.duration), wasmBytes: file?.decodedBodySize,
      },
    }
  } catch (e) {
    e.messages = [...messages, ...logs] // The last log lines often show the values of a failed check.
    await close()
    throw e
  }
}

/**
 * The intervals between frame times. A dropped frame is an interval of more than 1.5 times the median. `next` is the
 * interval after it. If `next` is short, the callback was only late and the display lost no frame.
 */
export function intervals(times) {
  const gaps = times.slice(1).map((t, i) => t - times[i])
  const frameMs = percentiles(gaps)
  const dropped = gaps.flatMap((ms, i) => (ms <= frameMs.p50 * 1.5 ? [] : [{
    frame: i + 1, at: round(times[i + 1] - times[0]), ms: round(ms), next: gaps[i + 1] && round(gaps[i + 1]), time: times[i + 1],
  }]))
  return { frameMs, dropped }
}

/**
 * Measures the live game. The game calls `requestAnimationFrame` by name, so a wrapper sees each frame.
 * `withGpu` false does not read the GPU times, so the test has less effect on the game.
 * `touches` has the times of the touch events. Then each late frame gets the two before it, and `sinceTouchMs` is for all frames.
 */
export async function measure({ win, nullblood, device }, seconds, withGpu = true, touches) {
  const real = win.requestAnimationFrame
  const frames = [] // [time of the frame, delay to the callback, CPU ms]
  const gpu = []
  const scales = [] // For each frame: the size of the 3D picture. 1 is the full size. `engine/gfx/pace.blood`
  const calibration = withGpu ? createCalibration(device) : undefined
  for (let i = 0; i < 10; i++) await calibration?.run() // Compiles it, and one after the other also raises the clock.
  if (calibration) { await sleep(150); calibration.times.length = 0 }
  const began = performance.now()
  win.requestAnimationFrame = (callback) => real.call(win, (now) => {
    const start = win.performance.now()
    callback(now)
    const work = win.performance.now() - start, last = frames.at(-1)
    if (last?.[0] === now) return void (last[2] += work) // The host waits for a frame too when it loads a picture.
    frames.push([now, start - now, work])
    scales.push(round(nullblood.pace?.() ?? 1))
    if (!withGpu || frames.length % 3) return
    const { gpuMs } = nullblood.perf()
    if (gpuMs?.total !== undefined && gpu.at(-1) !== gpuMs) gpu.push(gpuMs)
    if (frames.length % 6 === 0) calibration?.run()
  })
  while (performance.now() - began < seconds * 1000) await sleep(50)
  win.requestAnimationFrame = real
  if (frames.length < 3) throw Error(`only ${frames.length} frames in ${seconds} s`)

  const { frameMs, dropped } = intervals(frames.map((f) => f[0]))
  for (const d of dropped) {
    const [last, next] = [frames[d.frame - 1], frames[d.frame]]
    Object.assign(d, { cpuBefore: round(last[2]), lateBefore: round(last[1]), late: round(next[1]) })
  }
  const before = (time) => touches.slice(0, touches.findLastIndex((t) => t <= time) + 1)
  if (touches) for (const d of dropped) [d.sinceTouch, d.sinceTouchBefore] = before(d.time).slice(-2).reverse().map((t) => round(d.time - t))
  const labels = new Set(gpu.flatMap(Object.keys))
  const gpuPassMs = Object.fromEntries([...labels].map((l) => [l, percentiles(gpu.filter((g) => l in g).map((g) => g[l]))]))
  const { width, height } = win.document.querySelector('canvas')
  return {
    seconds, began: round(frames[0][0]), renderScale: sizes(scales), frameMs, cpuMs: percentiles(frames.map((f) => f[2])), lateMs: percentiles(frames.map((f) => f[1])), gpuPassMs,
    calibrationMs: calibration && percentiles(calibration.times),
    sinceTouchMs: touches && percentiles(frames.flatMap(([time]) => before(time).slice(-1).map((t) => time - t))),
    droppedFrames: dropped.length, dropped: dropped.slice(0, 60), width, height, env: nullblood.env,
  }
}

/** A picture at tick 120 of seed 1, equal on each device. The last 30 frames draw, so that effects over time are complete. */
export async function picture({ win, nullblood }) {
  let url = await nullblood.capture()
  let method = 'toDataURL'
  if (await isFlat(url)) {
    // Some browsers give an empty `toDataURL` for a WebGPU canvas. A 2D copy in the same task can work.
    const canvas = win.document.querySelector('canvas')
    const copy = document.createElement('canvas')
    copy.width = canvas.width
    copy.height = canvas.height
    nullblood.draw()
    copy.getContext('2d').drawImage(canvas, 0, 0)
    const second = copy.toDataURL('image/png')
    if (!await isFlat(second)) { url = second; method = 'drawImage' }
  }
  return { blob: await (await fetch(url)).blob(), method, flat: await isFlat(url), hash: nullblood.hash() }
}

async function isFlat(url) {
  const image = new Image()
  image.src = url
  await image.decode()
  const small = document.createElement('canvas')
  small.width = small.height = 128
  const context = small.getContext('2d')
  context.drawImage(image, 0, 0, 128, 128)
  const pixels = new Uint32Array(context.getImageData(0, 0, 128, 128).data.buffer)
  return pixels.every((p) => p === pixels[0])
}

/** `changes` has [frame, scale] for the first frame and each change. So the scale of each frame is known. */
function sizes(scales) {
  const changes = scales.map((scale, frame) => [frame, scale]).filter(([frame, scale]) => scale !== scales[frame - 1])
  return { min: Math.min(...scales), middle: percentiles(scales).p50, changes }
}

/** The control for dropped frames: a page that draws nothing. */
export async function idle(seconds) {
  const times = []
  const from = performance.now()
  await new Promise((resolve) => {
    const tick = (now) => { times.push(now); if (now - from < seconds * 1000) requestAnimationFrame(tick); else resolve() }
    requestAnimationFrame(tick)
  })
  const { frameMs, dropped } = intervals(times)
  return { data: { seconds, frameMs, droppedFrames: dropped.length, dropped: dropped.slice(0, 60) } }
}
