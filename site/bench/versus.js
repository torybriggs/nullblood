// AFTERGLOW on Nullblood against its original, on this device. `rivals.js` has the two games and the places.
import { createCalibration } from './calibration.js'
import { openGame, percentiles, round } from './game.js'
import { note, trackWebGL } from './memory.js'
import { original, PLACES, port, ride, watchPicture } from './rivals.js'

const GAMES = ['original', 'port']
const ROUNDS = 2 // A B A B at each place, because the phone gets warm.
const BATCHES = 5
const SLOW_MS = 60 // A weak computer: fewer pictures say enough, and more of them would take minutes.
const TARGET_MS = 90 // One batch. The card never rests in it, so its clock stays up.
const LATE_MS = 3 // Safari gives the time of a frame in whole ms, so 16 and 17 ms are both in time.
const HZ60 = 1000 / 60
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const plays = (await (await fetch(new URL('plays.json', import.meta.url))).json()).afterglow?.rides

/** A computer also gets Low, the step for a weak one. A phone does not need it. */
export const PICTURE_STEPS = matchMedia('(pointer: coarse)').matches ? ['medium', 'high'] : ['low', 'medium', 'high']

/** Opens the original in a frame. Its own data here is only what Auto found, and each start measures again. */
export async function openOriginal() {
  try { localStorage.removeItem('afterglow.auto.v4') } catch { /* no storage */ }
  const from = performance.now()
  const frame = document.createElement('iframe')
  const loaded = new Promise((resolve) => { frame.onload = resolve })
  frame.src = '/afterglow-original/index.html'
  document.body.append(frame)
  const errors = []
  const close = async () => {
    const gl = frame.contentWindow?.__game?.parts().renderer.gl.getContext()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    const empty = new Promise((resolve) => { frame.onload = resolve; setTimeout(resolve, 500) })
    frame.src = 'about:blank'
    await empty
    frame.remove()
  }
  note('original: load')
  while (frame.contentWindow.location.href === 'about:blank' || !frame.contentDocument.documentElement) await sleep(1)
  const memory = trackWebGL(frame.contentWindow) // Before the game makes its context.
  await loaded
  const win = frame.contentWindow
  if (!win.__game) { await close(); throw Error('the original is not at /afterglow-original/, or it did not start') }
  win.addEventListener('error', (e) => errors.push(`original: ${e.message}`))
  return { frame, win, close, errors, memory: memory.now, game: original(win), loadMs: round(performance.now() - from) }
}

export async function openPort(query) {
  let picture
  const session = await openGame('afterglow', `seed=1&paused&readback=0${query}`, (win) => { picture = watchPicture(win) })
  await session.nullblood.settled
  return { ...session, frame: session.win.frameElement, errors: session.nullblood.errors, game: port(session.win, picture), loadMs: session.load.readyMs }
}

/** The calibration needs a device. The original has none, so both games use this one. */
async function clockOf() {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }) ?? await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter?.features.has('timestamp-query')) return undefined
  const device = await adapter.requestDevice({ requiredFeatures: ['timestamp-query'] })
  const calibration = createCalibration(device)
  for (let i = 0; i < 5; i++) await calibration.run()
  return { ...calibration, close: () => device.destroy() }
}

export const show = (sessions, name) => { for (const g of GAMES) if (sessions[g]) sessions[g].frame.style.zIndex = g === name ? 0 : -1 }

/** ms for one picture at each place: the same picture `n` times, then one wait for the card. Both games are open. */
export async function pictures(quality) {
  if (!plays) throw Error('plays.json has no rides for AFTERGLOW')
  const sessions = {}
  let clock
  try {
    sessions.port = await openPort(`&pace=0&quality=${quality}`)
    sessions.original = await openOriginal()
    clock = await clockOf()
    const ratio = Math.min(devicePixelRatio, 2) // The canvas of the port. The original gets the same.
    const places = {}
    let size
    for (const place of PLACES) {
      const row = places[place.id] = {}
      for (const name of GAMES) {
        const { game } = sessions[name]
        show(sessions, name)
        game.quality(quality, ratio)
        const at = await ride(game, place, plays)
        row[name] = { at: { x: round(at.x), y: round(at.y), time: round(at.time) }, size: game.size(), rounds: [], calibrationMs: [] }
      }
      size = row.port.size
      // With a pixel ratio such as 1.25, one game rounds up and the other one down.
      if (size.some((v, i) => Math.abs(v - row.original.size[i]) > 1)) throw Error(`the canvas is not equal: original ${row.original.size}, port ${size}`)
      if (Math.abs(row.original.at.x - row.port.at.x) > 1) throw Error(`${place.id}: the bikes are not at one place: ${row.original.at.x} and ${row.port.at.x}`)
      for (let k = 0; k < ROUNDS; k++) for (const name of GAMES) {
        const { game } = sessions[name]
        show(sessions, name)
        const batch = async (n) => {
          const from = performance.now()
          for (let i = 0; i < n; i++) game.redraw()
          await game.wait()
          return (performance.now() - from) / n
        }
        await batch(2)
        const first = await batch(3)
        const n = Math.max(1, Math.min(40, Math.round(TARGET_MS / first)))
        const times = []
        for (let i = 0; i < (first > SLOW_MS ? 3 : BATCHES); i++) times.push(await batch(n))
        if (clock) { clock.times.length = 0; await clock.run(); row[name].calibrationMs.push(clock.times[0]) }
        row[name].rounds.push(percentiles(times).p50)
        await sleep(0) // The page stays alive.
      }
      for (const name of GAMES) row[name].pictureMs = round(row[name].rounds.reduce((a, b) => a + b, 0) / ROUNDS)
    }
    const errors = GAMES.flatMap((name) => sessions[name].errors)
    const memory = Object.fromEntries(GAMES.map((name) => [name, sessions[name].memory()]))
    const edges = Object.fromEntries(GAMES.map((name) => [name, sessions[name].game.edges()]))
    const drawn = Object.fromEntries(GAMES.map((name) => [name, sessions[name].game.drawn()]))
    return { data: { versus: 'pictures', edges, drawn, places, gpuMemory: memory, width: size[0], height: size[1] }, errors }
  } finally {
    clock?.close()
    for (const s of Object.values(sessions)) await s.close()
  }
}

/** Real frames at each place, with the look that the game selects by itself on this device. */
export async function live(name, seconds) {
  if (!plays) throw Error('plays.json has no rides for AFTERGLOW')
  const session = name === 'original' ? await openOriginal() : await openPort('')
  const { win, game } = session
  try {
    if (name === 'original') { // Auto measures behind the title, and stores its answer.
      for (let i = 0; i < 100 && !localStorage.getItem('afterglow.auto.v4'); i++) await sleep(50)
    }
    const places = {}
    for (const place of PLACES) {
      await ride(game, place, plays, 30) // The first half second of the real frames does not count, and it draws too.
      places[place.id] = await frames(win, game, seconds)
    }
    const all = Object.values(places).flatMap((p) => p.gaps.splice(0))
    for (const p of Object.values(places)) delete p.gaps
    return { data: { versus: 'live', game: name, loadMs: session.loadMs, places, all: summary(all), look: game.look(), edges: game.edges(), size: game.size(), drawn: game.drawn(), memory: session.memory?.() }, errors: [...session.errors] }
  } finally { await session.close() }
}

const summary = (gaps) => ({ ...percentiles(gaps), late: gaps.filter((ms) => ms > HZ60 + LATE_MS).length })

/** One callback of the screen rides the frames that are due, and draws the last one, as the live loop of both games does. */
async function frames(win, game, seconds) {
  const gaps = [], work = []
  const before = game.look()
  let drawn, base, done = 0
  await new Promise((resolve, reject) => {
    const tick = (now) => {
      try {
        base ??= now
        const due = Math.floor((now - base) * 0.06 + 0.5) + 1
        // Auto of the original can select 30 pictures in a second. Then it draws each second one.
        if (game.look().limit === 30 && drawn && now - drawn < 25) { win.requestAnimationFrame(tick); return }
        const from = win.performance.now()
        if (due - done > 8) done = due - 8
        while (done < due - 1) { game.skip(); done++ }
        if (done < due) { game.frame(); done++ } else game.redraw()
        const spent = win.performance.now() - from
        if (drawn) { game.pace(now - drawn, spent); if (now - base > 500) { gaps.push(now - drawn); work.push(spent) } }
        drawn = now
        if (now - base < seconds * 1000 + 500) win.requestAnimationFrame(tick); else resolve()
      } catch (e) { reject(e) }
    }
    win.requestAnimationFrame(tick)
  })
  if (gaps.length < 3) throw Error(`only ${gaps.length} frames in ${seconds} s`)
  return { gaps, frameMs: summary(gaps), cpuMs: percentiles(work), look: [before, game.look()], size: game.size(), drawn: game.drawn() }
}
