// The steps of a run. A step gives `data`, and possibly `errors` and `image`. It does not know the server or the screen.
import { watchTouches } from './late.js'
import { momentOf, replay } from './replay.js'
import { inWorker, measure, openGame, percentiles, picture, round } from './game.js'

export const QUALITY = ['low', 'medium', 'high']
/** The screen as the host gives it. The safe insets are 0, so that a fold or a toolbar changes less. */
const screenNow = () => {
  const scale = Math.min(devicePixelRatio, 2)
  return [Math.round(innerWidth * scale), Math.round(innerHeight * scale), scale, 0, 0, 0, 0]
}

export async function device() {
  const css = getComputedStyle(document.documentElement)
  const safe = Object.fromEntries(['top', 'right', 'bottom', 'left'].map((e) => [e, css.getPropertyValue(`--safe-${e}`)]))
  const times = []
  await new Promise((resolve) => {
    const tick = (now) => { times.push(now); if (times.length < 61) requestAnimationFrame(tick); else resolve() }
    requestAnimationFrame(tick)
  })
  let timerStepMs = Infinity
  for (let i = 0, last = performance.now(); i < 20000; i++) {
    const now = performance.now()
    if (now > last) timerStepMs = Math.min(timerStepMs, now - last)
    last = now
  }
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }) ?? await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
  const limits = {}
  if (adapter) for (const key in adapter.limits) if (typeof adapter.limits[key] === 'number') limits[key] = adapter.limits[key]
  const info = adapter?.info
  return {
    errors: adapter ? [] : ['no WebGPU adapter'],
    data: {
      userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, screen: [screen.width, screen.height], safe,
      standalone: matchMedia('(display-mode: standalone)').matches, touchPoints: navigator.maxTouchPoints, cores: navigator.hardwareConcurrency,
      isolated: crossOriginIsolated, timerStepMs: round(timerStepMs), emptyPageFrameMs: percentiles(times.slice(1).map((t, i) => t - times[i])),
      adapter: info && { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, fallback: info.isFallbackAdapter },
      features: adapter && [...adapter.features].sort(), limits, format: navigator.gpu?.getPreferredCanvasFormat(),
      wgsl: [...navigator.gpu?.wgslLanguageFeatures ?? []],
    },
  }
}

export async function hashes(game) {
  const t0 = performance.now()
  const bytes = await (await fetch(`/${game}/game.wasm`, { cache: 'no-store' })).arrayBuffer()
  const t1 = performance.now()
  await WebAssembly.compile(bytes)
  const t2 = performance.now()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const options = { quality: 1, screen: screenNow(), caps: [] }
  const run = await inWorker('hash-worker.js', { game, bytes, options }).then((answer) => answer.run)
  return {
    data: {
      ...run, options, downloadMs: round(t1 - t0), compileMs: round(t2 - t1), bytes: bytes.byteLength,
      sha256: [...digest].map((b) => b.toString(16).padStart(2, '0')).join(''),
    },
  }
}

/** Loads one game, goes to the moment of its play in `moments.json`, and measures that. */
export async function play(game, { scale, ...options }) {
  const moment = momentOf(game)
  let player
  return sample(game, {
    ...options, seconds: Math.max(0.3, (moment.to - moment.from) / 60 * scale), query: 'paused',
    ready: async (win) => { player = replay({ win, nullblood: win.nullblood }, moment); await player.start() },
    end: () => { player.stop(); return { play: moment.play, from: moment.from, to: player.tick() } },
  })
}

/** Loads and measures one game. `ready(win)` can wait for the person or start a play. `query` can add switches of the host. */
export async function sample(game, { quality = 1, seconds = 2.5, image = false, query = '', gpu = true, ready, end } = {}) {
  const session = await openGame(game, `seed=1&quality=${QUALITY[quality]}${query && `&${query}`}`)
  const errors = session.nullblood.errors
  try {
    await session.nullblood.settled // Some pipelines compile after the first picture.
    await new Promise((resolve) => setTimeout(resolve, 500)) // The first frames compile pipelines.
    await ready?.(session.win)
    const data = { ...session.load, ...await measure(session, seconds, gpu) }
    // The own log of the host, with the marks of its GPU reads and records.
    if (!gpu) { const { late, missedFrames, latePairs } = session.nullblood.perf(); data.host = { late, missedFrames, latePairs } }
    data.moment = end?.()
    const shot = image ? await picture(session) : undefined
    if (shot) data.image = { method: shot.method, flat: shot.flat, tick: session.nullblood.perf().ticks, hash: shot.hash }
    data.loadMs = session.nullblood.perf().loadMs // Again, because some pipelines were not ready at the first picture.
    data.memory = session.memory()
    data.messages = session.messages()
    if (shot?.flat) data.messages.push('the picture has one color only') // Correct for labaudio. Compare with the Mac.
    return { data, errors: [...errors], image: shot?.blob }
  } finally { await session.close() }
}

/**
 * Real play. The three parts separate the effects of sound and of touch on late frames:
 * no touch and no sound, then touch with sound, then sound with no touch. The first touch starts the sound.
 */
export async function session(ctx, game, scale = 1) {
  const open = await openGame(game, 'seed=1&quality=medium')
  const touches = watchTouches(open.win)
  const part = async (seconds) => {
    const data = await measure(open, seconds * scale, false, touches)
    return { ...data, host: open.nullblood.perf().late, audio: await Promise.race([open.nullblood.audio.measure(), new Promise((r) => setTimeout(r, 1000))]) }
  }
  try {
    ctx.say('First, do not touch')
    const quiet = await part(15)
    ctx.say('Now play! Move and jump')
    while (!touches.length) await new Promise((resolve) => setTimeout(resolve, 100))
    await ctx.part({ quiet })
    const playing = await part(30)
    ctx.say('Take your hands away')
    await new Promise((resolve) => setTimeout(resolve, 2000))
    const after = await part(15)
    return { errors: [...open.nullblood.errors], data: { quiet, playing, after, touches: touches.length } }
  } finally { await open.close() }
}

/** Opens a game as a visitor does, looks at it, and leaves it open. The caller then goes to a new page, as a visitor does. */
export async function visit(game, seconds) {
  const { nullblood, load, memory } = await openGame(game, 'seed=1')
  await nullblood.settled
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  return { data: { firstFrameMs: load.firstFrameMs, loadMs: nullblood.perf().loadMs, retry: load.retry, memory: memory() }, errors: [...nullblood.errors] }
}

/** One sample each second. `part` sends the samples so far, so that a crash loses 15 seconds or less. */
export async function heat(ctx, game, seconds) {
  const session = await openGame(game, `seed=1&quality=high`)
  const samples = []
  try {
    for (let second = 1; second <= seconds; second++) {
      const { frameMs, cpuMs, gpuPassMs, calibrationMs, droppedFrames, width, height } = await measure(session, 1)
      samples.push({ second, frame: frameMs.p50, slow: frameMs.max, cpu: cpuMs.p50, gpu: gpuPassMs.total?.p50, gpuMax: gpuPassMs.total?.max, calibration: calibrationMs?.p50, dropped: droppedFrames, width, height })
      ctx.say(`${game}: ${seconds - second} seconds left`)
      if (second % 15 === 0 && second < seconds) await ctx.part({ samples })
    }
    return { errors: [...session.nullblood.errors], data: { samples } }
  } finally { await session.close() }
}
