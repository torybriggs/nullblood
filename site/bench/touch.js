// The guided test. Each step waits for the person. `ctx.ask(text, answers)` shows a panel and gives the answer.
import { openGame, percentiles, round } from './game.js'

const SKIP = 'Skip'
const viewport = () => [innerWidth, innerHeight]

/**
 * Real touches on a real game. `toFrameMs` is from the touch to the start of the next frame of the game.
 * `toGpuDoneMs` is to the end of the GPU work of that frame. The display adds more time, which a page cannot measure.
 */
export async function taps(ctx) {
  const session = await openGame('knell', 'seed=1&quality=medium')
  const { win, nullblood } = session
  const toHandler = [], toFrame = [], toGpuDone = []
  const waiting = []
  try {
    const real = win.requestAnimationFrame
    win.requestAnimationFrame = (callback) => real.call(win, (now) => {
      const touches = waiting.splice(0)
      const start = win.performance.now()
      callback(now)
      for (const at of touches) toFrame.push(start - at)
      if (touches.length) nullblood.idle().then(() => { for (const at of touches) toGpuDone.push(win.performance.now() - at) })
    })
    const done = new Promise((resolve) => {
      win.addEventListener('pointerdown', (e) => {
        toHandler.push(win.performance.now() - e.timeStamp)
        waiting.push(e.timeStamp)
        if (toHandler.length === 10) setTimeout(resolve, 400, 'done')
        else ctx.say(`Tap the picture ${10 - toHandler.length} more times`)
      }, { capture: true })
    })
    const answer = await Promise.race([done, ctx.ask('Tap the picture 10 times', [SKIP])])
    const firstTap = answer === SKIP ? undefined : await ctx.ask('Did your first tap make a sound?', ['Yes', 'No'])
    return {
      errors: [...nullblood.errors],
      data: { skipped: answer === SKIP, firstTap, toHandlerMs: percentiles(toHandler), toFrameMs: percentiles(toFrame), touchToGpuDoneMs: percentiles(toGpuDone) },
    }
  } finally { await session.close() }
}

/** Two fingers for one second, then a drag. It also finds a page that zooms, scrolls or cancels a touch. */
export async function fingers(ctx) {
  const pad = document.createElement('div')
  pad.className = 'pad'
  document.body.append(pad)
  const down = new Map()
  const counts = { most: 0, cancelled: 0, moves: 0, joined: 0 }
  const gaps = []
  let travel = 0, last = 0, since = 0, onTwo, onDrag
  const two = new Promise((resolve) => { onTwo = resolve })
  const drag = new Promise((resolve) => { onDrag = resolve })
  const start = { zoom: visualViewport.scale, top: visualViewport.pageTop }
  let watch
  pad.addEventListener('pointerdown', (e) => {
    pad.setPointerCapture(e.pointerId)
    down.set(e.pointerId, [e.clientX, e.clientY])
    counts.most = Math.max(counts.most, down.size)
    last = 0
    travel = 0
    since = performance.now()
  })
  pad.addEventListener('pointermove', (e) => {
    const old = down.get(e.pointerId)
    if (!old) return
    counts.moves++
    counts.joined += e.getCoalescedEvents?.().length ?? 0
    if (down.size === 1) {
      if (last) gaps.push(e.timeStamp - last)
      last = e.timeStamp
      travel += Math.hypot(e.clientX - old[0], e.clientY - old[1])
      if (travel > 1200) onDrag('done')
    }
    down.set(e.pointerId, [e.clientX, e.clientY])
  })
  for (const type of ['pointerup', 'pointercancel']) {
    pad.addEventListener(type, (e) => { down.delete(e.pointerId); if (type === 'pointercancel') counts.cancelled++ })
  }
  try {
    watch = setInterval(() => { if (down.size >= 2 && performance.now() - since > 1000) onTwo('done') }, 50)
    const first = await Promise.race([two, ctx.ask('Put two fingers on the dark area', [SKIP])])
    const second = await Promise.race([drag, ctx.ask('Now drag one finger in circles', [SKIP])])
    return {
      data: {
        twoFingers: first, drag: second, ...counts, moveGapMs: percentiles(gaps),
        zoomed: visualViewport.scale !== start.zoom, scrolled: visualViewport.pageTop !== start.top,
      },
    }
  } finally { clearInterval(watch); pad.remove() }
}

/** The game must continue, with a canvas that fits, after a fold or a rotation. */
export async function fold(ctx) {
  const session = await openGame('knell', 'seed=1&quality=medium')
  const { win, nullblood } = session
  try {
    const canvas = win.document.querySelector('canvas')
    const before = viewport()
    const events = []
    const from = performance.now()
    let settled
    const changed = new Promise((resolve) => {
      win.addEventListener('resize', () => {
        events.push({ at: round(performance.now() - from), viewport: viewport() })
        clearTimeout(settled)
        settled = setTimeout(resolve, 1500, 'done')
      })
    })
    const tick = nullblood.snapshot().tick
    const answer = await Promise.race([changed, ctx.ask('Turn the phone, or change its screen', [SKIP])])
    const scale = nullblood.env.scale
    const fits = Math.abs(canvas.width - canvas.clientWidth * scale) <= 1 && Math.abs(canvas.height - canvas.clientHeight * scale) <= 1
    const errors = [...nullblood.errors]
    if (!fits) errors.push(`the canvas is ${canvas.width}x${canvas.height}, the page is ${canvas.clientWidth}x${canvas.clientHeight}`)
    const image = await (await fetch(await nullblood.capture())).blob()
    return { errors, image, data: { skipped: answer === SKIP, before, after: viewport(), events, fits, ticks: nullblood.snapshot().tick - tick } }
  } finally { await session.close() }
}

const HEAR = ['I hear it', 'I can\'t hear it']

/** A plain tone of the browser, then the music and one effect of the engine, then the music in silent mode. */
export async function sounds(ctx) {
  const heard = {}
  await ctx.ask('Turn silent mode OFF', ['It is off'])
  // Each sound starts in the click itself. iOS can refuse a later start.
  let context
  await ctx.ask('Set the volume to the middle', ['Play a tone'], () => { context = new AudioContext(); context.resume() })
  const tone = context.createOscillator()
  const gain = context.createGain()
  gain.gain.value = 0.15
  tone.connect(gain).connect(context.destination)
  tone.start()
  heard.tone = await ctx.ask('A steady tone', HEAR)
  tone.stop()
  const plain = { state: context.state, sampleRate: context.sampleRate, baseMs: round(context.baseLatency * 1000), outputMs: round((context.outputLatency ?? 0) * 1000) }
  await context.close()

  const session = await openGame('labaudio', 'seed=1')
  try {
    const { nullblood } = session
    let started
    await ctx.ask('Next: music from the engine', ['Play music'], () => { started = nullblood.audio.start() })
    await Promise.race([started, new Promise((resolve) => setTimeout(resolve, 3000))])
    heard.music = await ctx.ask('Music', HEAR)
    const jump = () => { nullblood.key('Space', true); setTimeout(() => nullblood.key('Space', false), 60) }
    const jumps = setInterval(jump, 2500)
    jump()
    heard.effect = await ctx.ask('A bell every 2 seconds', HEAR)
    await ctx.ask('Go to another app for 5 seconds, then come back here', ['I\'m back'], () => nullblood.audio.start())
    heard.returnedState = nullblood.audio.state()
    heard.afterReturn = await ctx.ask('Is the sound back?', HEAR)
    heard.returnedLaterState = nullblood.audio.state()
    clearInterval(jumps)
    const stats = await nullblood.audio.measure()
    const silent = await ctx.ask('Turn silent mode ON', ['It is on', SKIP])
    if (silent !== SKIP) {
      heard.silentMusic = await ctx.ask('Silent mode: music', HEAR)
      await ctx.ask('Turn silent mode OFF', ['It is off'])
    }
    return { errors: [...nullblood.errors], data: { heard, plain, engine: stats, sessionType: session.win.navigator.audioSession?.type } }
  } finally { await session.close() }
}
