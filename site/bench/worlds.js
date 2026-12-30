// How large one world can be with all of it in memory. `labwide` is a 2D cave of screens and `labvast` a 3D land of lots, and the seed of
// a page is the size. Each step has one size on a new page: a phone that stops the page names the size that was too much.
import { intervals, measure, openGame, percentiles, round } from './game.js'
import { time } from './still.js'

const M = 1000000
/** `sizes`: what a phone tries, small to large. `seed`: the size as the lab takes it. `most`: up to here, all of the world also goes in one picture. */
export const WORLDS = {
  wide: { game: 'labwide', name: '2D cave', unit: 'screens', sizes: [64, 256, 1024, 4096, 16384, 65536], seed: (n) => n, most: 4096, tune: { speed: 20 } },
  paintings: { game: 'labwide', name: '2D, pictures of 1024 x 1024', unit: 'pictures', sizes: [16, 64, 128, 256], seed: (n) => n * M + 64, most: 0, tune: { speed: 20 } },
  vast: { game: 'labvast', name: '3D land of meshes', unit: 'm wide', shown: (n) => n * 128, sizes: [4, 8, 16, 32], seed: (n) => n, most: 16, tune: { speed: 40 } },
  vale: { game: 'labvast', name: '3D land of nullblood.land', unit: 'm wide', shown: (n) => n * 128, sizes: [4, 8, 16, 32, 64], seed: (n) => n + M, most: 16, tune: { speed: 40 } },
  // The other way: only the places near the player are in memory. `size` is how many places the player walks through.
  places: { game: 'labplaces', name: '3D, one place after the other', unit: 'places', sizes: [30], limit: 150 },
}

/** ms for one call of `f`, which stays in the processor. The middle of five. */
function each(f) {
  let n = 1
  const run = () => { const from = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - from) / n }
  while (run() * n < 8 && n < 4096) n *= 2
  return round(Array.from({ length: 5 }, run).sort((a, b) => a - b)[2])
}

const query = (more) => `${more}&pace=0&quality=medium&scale=${Math.min(devicePixelRatio, 2)}`
const mb = (bytes) => Math.round(bytes / 2 ** 20 * 10) / 10

/** The start and the memory of a world, then the time of a tick and of a picture. The page stays open for `use`, for a test that looks at the process. */
export async function still(kind, size, use) {
  const { game, seed, most, tune } = WORLDS[kind]
  const session = await openGame(game, query(`paused&seed=${seed(size)}`))
  try {
    const { nullblood } = session, { loadMs, readyMs, firstFrameMs } = session.load
    for (const [name, value] of Object.entries(tune)) nullblood.tune(name, value)
    for (let i = 0; i < 3; i++) { nullblood.step(1); nullblood.draw() }
    await nullblood.settled
    await nullblood.idle()
    const m = session.memory(), out = { openMs: round(loadMs.open - loadMs.compile), readyMs, firstFrameMs, loadMs, wasmMb: mb(m.wasm), gpuMb: mb(m.gpu), gpuPeakMb: mb(m.peak), canvasMb: mb(m.canvas), top: m.top }
    out.process = await use?.()
    const picture = () => time({ redraw: () => nullblood.draw(), wait: () => nullblood.idle() })
    out.tickMs = each(() => nullblood.step(1))
    out.drawMs = await picture()
    if (kind === 'wide') { // The part of a tick that looks at the save.
      nullblood.tune('keeps', 0)
      out.tickNoSaveMs = each(() => nullblood.step(1))
      nullblood.tune('keeps', 1)
    }
    if (size <= most) {
      nullblood.tune('near', 0)
      nullblood.step(1)
      nullblood.draw()
      await nullblood.idle()
      out.all = { tickMs: each(() => nullblood.step(1)), drawMs: await picture(), gpuMb: mb(session.memory().gpu), wasmMb: mb(session.memory().wasm) }
    }
    return { data: out, errors: [...nullblood.errors] }
  } finally { await session.close() }
}

/** ms that a start needs more when it has this save. */
function readTime(nullblood, saved) {
  const start = (more) => { const from = performance.now(); nullblood.reset(1, more); return performance.now() - from }
  const plain = [], full = []
  for (let i = 0; i < 4; i++) { plain.push(start()); full.push(start({ saved })) }
  return round(Math.min(...full) - Math.min(...plain))
}

/**
 * The player crosses the world with real frames. The cave has the save of a real visit: a page with a seed has none, so this page starts
 * with a small cave and gets the size after that. `save` has each write of the page.
 */
export async function crossing(kind, size, seconds) {
  const { game, seed, tune } = WORLDS[kind], real = kind === 'wide', key = `nullblood/${game}`
  if (real) localStorage.removeItem(key)
  const writes = []
  let saved = ''
  const session = await openGame(game, query(real ? 'stats=0' : `seed=${seed(size)}`), (win) => {
    const set = win.Storage.prototype.setItem
    win.Storage.prototype.setItem = function (name, text) {
      const from = performance.now()
      let ok = false
      try { set.call(this, name, text); ok = true } finally { if (name === key) { writes.push({ ms: performance.now() - from, letters: text.length, ok }); saved = text } }
    }
  })
  try {
    const { nullblood } = session
    for (const [name, value] of Object.entries(tune)) nullblood.tune(name, value)
    if (real) nullblood.tune('screens', size)
    await new Promise((resolve) => setTimeout(resolve, 700))
    writes.length = 0
    const asked = nullblood.perf().heapAskedBytes
    const { frameMs, cpuMs, droppedFrames, dropped, width, height } = await measure(session, seconds, false)
    const askedKb = Math.round((nullblood.perf().heapAskedBytes - asked) / frameMs.n / 1024)
    const worst = writes.toSorted((a, b) => b.ms - a.ms)[0]
    const save = real ? { writes: writes.length, refused: writes.filter((w) => !w.ok).length, letters: worst?.letters, writeMs: worst && round(worst.ms), readMs: saved && readTime(nullblood, saved) } : undefined
    return { data: { seconds, frameMs, cpuMs, askedKb, droppedFrames, dropped: dropped.slice(0, 12), save, width, height }, errors: [...nullblood.errors] }
  } finally {
    await session.close()
    if (real) localStorage.removeItem(key)
  }
}

const KINDS = 3 // Of the places in `labplaces`.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The player walks through `count` places of `labplaces`, `seconds` for each. A place comes before the player is there and goes after that.
 * `rounds`: the memory each time that all kinds of places came and went one time more. `joins`: from the first work on a place until the
 * last place is gone, the longest time between two frames, the longest work of one frame, when the place was complete, and when its sound was here. `sound` is the state of
 * the sound: a browser that waits for a touch has no sound here. `use(round)` can look at the process.
 */
export async function places(count, seconds, use) {
  const lines = [], frames = [], rounds = [], long = []
  const session = await openGame('labplaces', query('stats=0'), (win) => {
    const log = win.console.log.bind(win.console)
    win.console.log = (text) => { const [, what, n] = /^place (\w+) (\d+)$/.exec(text) ?? []; if (what) lines.push({ what, n: Number(n), at: win.performance.now() }); else log(text) }
  })
  try {
    const { nullblood, win } = session, { audio } = nullblood
    await Promise.race([audio.start().catch(() => {}), sleep(1000)])
    nullblood.tune('speed', 48 / seconds)
    const real = win.requestAnimationFrame
    win.requestAnimationFrame = (callback) => real.call(win, (now) => {
      const from = win.performance.now()
      callback(now)
      const work = win.performance.now() - from, last = frames.at(-1)
      if (last?.at === now) last.work += work; else frames.push({ at: now, work }) // The host waits for a frame too when it loads a picture.
      if (last && now - last.at > 45) long.push({ ms: round(now - last.at), at: now, tick: nullblood.state().tick, round: rounds.length + 1, workBefore: round(last.work) })
    })
    const first = lines.length, limit = performance.now() + (count + 3) * seconds * 1500
    for (let i = first; rounds.length < count / KINDS;) {
      if (performance.now() > limit) throw Error(`only ${rounds.length} rounds: ${JSON.stringify(lines.slice(-4))}`)
      await sleep(20)
      const gone = lines.slice(i).findIndex((l) => l.what === 'goes' && l.n % KINDS === KINDS - 1)
      if (gone < 0) continue
      i += gone + 1
      await sleep(60) // The next frame destroys the buffers.
      const m = session.memory(), heard = await Promise.race([audio.measure(), sleep(300)])
      rounds.push({ wasmMb: mb(m.wasm), gpuMb: mb(m.gpu), objects: m.objects, peakMb: mb(m.peak), soundMb: heard?.bytes && mb(heard.bytes), gaps: heard?.gaps, jumps: heard?.jumps, process: await use?.(rounds.length) })
    }
    win.requestAnimationFrame = real
    const at = (what, n) => lines.find((l) => l.what === what && l.n === n)?.at
    const joins = []
    for (let n = 1; n < count; n++) {
      const [from, to, ready, sounds] = [at('begins', n), at('goes', n - 1), at('ready', n), at('sounds', n)], part = frames.filter((f) => f.at >= from - 20 && f.at <= to + 40)
      if (!part.length) continue // It came before the measurement.
      joins.push({ longestMs: round(Math.max(...part.slice(1).map((f, i) => f.at - part[i].at))), workMs: round(Math.max(...part.map((f) => f.work))), readyMs: ready && round(ready - from), soundMs: sounds && round(sounds - from), late: !ready || ready > from + seconds * 600 })
    }
    // What came in the time from 100 ms before a long frame until its end: the steps of the places, and the files.
    const files = win.performance.getEntriesByType('resource').map((r) => ({ name: r.name.split('/').at(-1), at: r.responseEnd }))
    for (const l of long) {
      const near = (at) => at > l.at - l.ms - 100 && at <= l.at + 20
      l.places = lines.filter((e) => near(e.at)).map((e) => `${e.what} ${e.n}`)
      l.files = files.filter((f) => near(f.at)).map((f) => f.name)
    }
    const m = session.memory(), { frameMs, dropped } = intervals(frames.map((f) => f.at))
    return {
      data: {
        world: { kind: 'places', size: count }, seconds, readyMs: session.load.readyMs, wasmMb: mb(m.wasm), gpuMb: mb(m.gpu), gpuPeakMb: mb(m.peak), canvasMb: mb(m.canvas), top: m.top,
        sound: audio.state(), rounds, joins, long, crossing: { frameMs, cpuMs: percentiles(frames.map((f) => f.work)), droppedFrames: dropped.length, dropped: dropped.slice(0, 20) },
      },
      errors: [...nullblood.errors, ...joins.some((j) => !j.readyMs) ? [`${joins.filter((j) => !j.readyMs).length} places were never complete`] : []],
    }
  } finally { await session.close() }
}

/** One step of the page: `part` sends what is there before the next page opens, so a stop does not lose it. */
export async function world(kind, size, part, seconds) {
  if (kind === 'places') return places(size, seconds * 0.4)
  const a = await still(kind, size)
  await part(a.data)
  const b = await crossing(kind, size, seconds)
  return { data: { world: { kind, size }, ...a.data, crossing: b.data }, errors: [...a.errors, ...b.errors] }
}
