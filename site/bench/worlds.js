// How large one world can be with all of it in memory. `labwide` is a 2D cave of screens and `labvast` a 3D land of lots, and the seed of
// a page is the size. Each step has one size on a new page: a phone that stops the page names the size that was too much.
import { intervals, lostDevice, measure, openGame, percentiles, round } from './game.js'
import { time } from './still.js'
import { watchWork } from './watch.js'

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

/** Ground in squares of 16 m that load while the player walks. `block`: a zone has block x block squares. `mix` 0: each square has four groups. */
export const SQUARES = {
  'mix-1': { block: 1 }, 'mix-2': { block: 2 }, 'full-1': { block: 1, mix: 0 }, 'full-2': { block: 2, mix: 0 },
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
 * last place is gone, the longest time between two frames, the longest work of one frame, the longest time in `fetch` in one frame, the most
 * downloads that started in one frame, when the place was complete, and when its sound was here. `slow`: each time of 25 ms or more between
 * two frames, with the steps of the places and the work of the page in that time (`watch.js`). `sound` is the state of
 * the sound: a browser that waits for a touch has no sound here. `use(round)` can look at the process.
 */
export async function places(count, seconds, use) {
  let work
  const lines = [], frames = [], rounds = [], long = []
  const session = await openGame('labplaces', query('stats=0'), (win) => {
    work = watchWork(win)
    const log = win.console.log.bind(win.console)
    win.console.log = (text) => { const [, what, n] = /^place (\w+) (\d+)$/.exec(text) ?? []; if (what) lines.push({ what, n: Number(n), at: win.performance.now() }); else log(text) }
  })
  try {
    const { nullblood, win } = session, { audio } = nullblood
    await Promise.race([audio.start().catch(() => {}), sleep(1000)])
    nullblood.tune('speed', 48 / seconds)
    const real = win.requestAnimationFrame, download = win.fetch
    let inside = false
    win.fetch = (...all) => {
      const from = win.performance.now(), answer = download.apply(win, all), ms = win.performance.now() - from, mine = frames.at(-1)
      if (mine) { mine.fetches++; mine.fetchMs += ms; if (!inside) mine.work += ms } // The host starts some of them after the callback, in the same frame.
      return answer
    }
    win.requestAnimationFrame = (callback) => real.call(win, (now) => {
      const last = frames.at(-1), from = win.performance.now()
      if (last?.at !== now) frames.push({ at: now, work: 0, fetchMs: 0, fetches: 0 }) // The host waits for a frame too when it loads a picture.
      const mine = frames.at(-1)
      inside = true
      callback(now)
      inside = false
      mine.work += win.performance.now() - from
      if (last && now - last.at > 45) long.push({ ms: round(now - last.at), at: now, tick: nullblood.state().tick, round: rounds.length + 1, workBefore: round(last.work) })
    })
    const first = lines.length, limit = performance.now() + (count + 3) * Math.max(seconds, 1) * 1500 // A place needs 0.7 s to load.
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
    win.fetch = download
    const at = (what, n) => lines.find((l) => l.what === what && l.n === n)?.at
    const joins = []
    for (let n = 1; n < count; n++) {
      const [from, to, ready, sounds] = [at('begins', n), at('goes', n - 1), at('ready', n), at('sounds', n)], part = frames.filter((f) => f.at >= from - 20 && f.at <= to + 40)
      if (!part.length) continue // It came before the measurement.
      joins.push({ longestMs: round(Math.max(...part.slice(1).map((f, i) => f.at - part[i].at))), workMs: round(Math.max(...part.map((f) => f.work))), fetchMs: round(Math.max(...part.map((f) => f.fetchMs))), fetches: Math.max(...part.map((f) => f.fetches)), readyMs: ready && round(ready - from), soundMs: sounds && round(sounds - from), late: !ready || ready > from + seconds * 600 })
    }
    // What came in the time from 100 ms before a long frame until its end: the steps of the places, and the files.
    const files = win.performance.getEntriesByType('resource').map((r) => ({ name: r.name.split('/').at(-1), at: r.responseEnd }))
    for (const l of long) {
      const near = (at) => at > l.at - l.ms - 100 && at <= l.at + 20
      l.places = lines.filter((e) => near(e.at)).map((e) => `${e.what} ${e.n}`)
      l.files = files.filter((f) => near(f.at)).map((f) => f.name)
    }
    // The frames that a person can see. A frame starts with `at`, and its own work is in the time after that.
    const slow = frames.slice(1).flatMap((f, i) => {
      const { at: from, work: ms } = frames[i]
      return f.at - from < 25 ? [] : [{ ms: round(f.at - from), work: round(ms), places: lines.filter((l) => l.at >= from && l.at < f.at).map((l) => `${l.what} ${l.n}`), sinceBegin: round(from - (lines.findLast((l) => l.what === 'begins' && l.at <= f.at)?.at ?? from)), did: work.during(from, f.at) }]
    })
    const m = session.memory(), { frameMs, dropped } = intervals(frames.map((f) => f.at))
    return {
      data: {
        world: { kind: 'places', size: count }, seconds, readyMs: session.load.readyMs, wasmMb: mb(m.wasm), gpuMb: mb(m.gpu), gpuPeakMb: mb(m.peak), canvasMb: mb(m.canvas), top: m.top,
        sound: audio.state(), rounds, joins, long, slow, crossing: { frameMs, cpuMs: percentiles(frames.map((f) => f.work)), droppedFrames: dropped.length, dropped: dropped.slice(0, 20) },
      },
      errors: [...nullblood.errors, ...joins.some((j) => !j.readyMs) ? [`${joins.filter((j) => !j.readyMs).length} places were never complete`] : []],
    }
  } finally { await session.close() }
}

/**
 * Ground in squares that come and go around the player (`labsquares`). `still`: the squares are there and nothing moves. `walk`: the game
 * makes new squares, `speed` in meters for each second. `count` adds the bytes and the calls for each frame, and it needs time of its own.
 */
export async function squares({ block = 1, mix = 1, loose = 0, speed = 5.6, seconds = 10, count = true }) {
  const session = await openGame('labsquares', query('stats=0'))
  try {
    const { nullblood, win } = session, tune = (o) => { for (const [name, value] of Object.entries(o)) nullblood.tune(name, value) }
    /** Holds the frames of the page while `f` runs, so only `f` draws. */
    const alone = async (f) => {
      const real = win.requestAnimationFrame, held = []
      win.requestAnimationFrame = (callback) => { held.push(callback); return 0 }
      await sleep(50)
      await nullblood.idle()
      try { return await f() } finally { win.requestAnimationFrame = real; for (const callback of held) real.call(win, callback) }
    }
    const picture = () => alone(() => time({ redraw: () => nullblood.draw(), wait: () => nullblood.idle() }))
    /** ms of our own code for one picture. The page waits for the card after a few of them: a phone lost its device after a loop with no wait. */
    const code = () => alone(async () => {
      const list = []
      for (let i = 0; i < 15; i++) {
        const from = performance.now()
        for (let n = 0; n < 16; n++) nullblood.draw()
        list.push((performance.now() - from) / 16)
        await nullblood.idle()
      }
      return percentiles(list).p50
    })
    tune({ speed: 0, block, mix, loose, hold: 1 })
    await sleep(2500) // One square for each frame, and about 70 to 100 squares.
    const hiddenMs = await code(), hiddenGpuMs = await picture()
    const list = [], sums = { bytes: 0, calls: 0, binds: 0, buffers: 0 }
    const restore = count ? counters(win, sums) : () => {}
    const real = win.requestAnimationFrame
    const follow = () => { win.requestAnimationFrame = (callback) => real.call(win, (now) => {
      Object.assign(sums, { bytes: 0, calls: 0, binds: 0, buffers: 0 })
      const from = win.performance.now()
      callback(now)
      list.push({ at: now, work: win.performance.now() - from, ...sums })
    }) }
    follow()
    await sleep(300)
    const shown = list.length
    tune({ hold: 0 })
    await sleep(500)
    const all = list.slice(shown - 1), between = (rows) => rows.slice(1).map((f, i) => f.at - rows[i].at)
    const show = { longestMs: round(Math.max(...between(all))), workMs: round(Math.max(...all.map((f) => f.work))), bytes: Math.max(...all.map((f) => f.bytes)), calls: all.at(-1).calls, callsHidden: list[shown - 1].calls, binds: all.at(-1).binds }
    win.requestAnimationFrame = real
    const stillMs = await code(), stillGpuMs = await picture(), before = session.memory()
    follow()
    list.length = 0
    tune({ speed })
    const memory = []
    for (let i = 0; i < 5; i++) { await sleep(seconds * 200); const m = session.memory(); memory.push({ wasmMb: mb(m.wasm), gpuMb: mb(m.gpu), objects: m.objects, peakMb: mb(m.peak) }) }
    win.requestAnimationFrame = real
    restore()
    const frames = list.slice(1), of = (key) => { const p = percentiles(frames.map((f) => f[key])); return { p50: p.p50, p99: p.p99, max: p.max } }
    return {
      data: {
        world: { kind: 'squares', size: block }, readyMs: session.load.readyMs, wasmMb: memory.at(-1).wasmMb, gpuMb: memory.at(-1).gpuMb, canvasMb: mb(session.memory().canvas),
        block, mix, loose, speed, seconds, count, meters: round(speed * seconds), hiddenMs, hiddenGpuMs, stillMs, stillGpuMs, show, start: { wasmMb: mb(before.wasm), gpuMb: mb(before.gpu), objects: before.objects }, memory,
        crossing: { frameMs: percentiles(between(frames)), cpuMs: of('work'), late: between(frames).filter((ms) => ms > 20).length }, bytes: of('bytes'), calls: of('calls'), binds: of('binds'), buffers: frames.reduce((sum, f) => sum + f.buffers, 0),
      },
      errors: [...nullblood.errors],
    }
  } finally { await session.close() }
}

/**
 * Sends pictures in one turn of the page and does not wait for the card, as a wrong test did. It shows what a phone does then. No game does
 * this: the browser gives the next frame when the card has room. `lost` is the answer of the browser, if it took the device away.
 */
export async function flood(most) {
  const session = await openGame('labsquares', query('stats=0')), lost = lostDevice().catch((e) => e.lost)
  try {
    const { nullblood, win } = session
    for (const [name, value] of Object.entries({ speed: 0, hold: 1 })) nullblood.tune(name, value)
    await sleep(2500)
    win.requestAnimationFrame = () => 0
    await sleep(50)
    await nullblood.idle()
    const from = performance.now()
    let pictures = 0, stopped
    try { for (; pictures < most; pictures++) nullblood.draw() } catch (e) { stopped = e.message }
    const cpuMs = round(performance.now() - from)
    const answer = await Promise.race([lost, nullblood.idle().then(() => undefined, () => lost), sleep(15000).then(() => 'no answer in 15 s')])
    return { data: { most, pictures, stopped, cpuMs, allMs: round(performance.now() - from), lost: answer, messages: session.messages().slice(-5) } }
  } finally { await session.close() }
}

/** Counts what a page sends to the card. The answer puts the calls back. */
function counters(win, sums) {
  const undo = []
  const count = (type, name, add) => {
    const real = win[type].prototype[name]
    win[type].prototype[name] = function (...a) { add(a); return real.apply(this, a) }
    undo.push(() => { win[type].prototype[name] = real })
  }
  count('GPUQueue', 'writeBuffer', ([, , data, , size]) => { sums.bytes += size ?? data.byteLength })
  count('GPURenderPassEncoder', 'drawIndexed', () => { sums.calls++ })
  count('GPURenderPassEncoder', 'drawIndexedIndirect', () => { sums.calls++ })
  count('GPURenderPassEncoder', 'setIndexBuffer', () => { sums.binds++ })
  count('GPUDevice', 'createBuffer', () => { sums.buffers++ })
  return () => { for (const f of undo) f() }
}

/** One step of the page: `part` sends what is there before the next page opens, so a stop does not lose it. */
export async function world(kind, size, part, seconds) {
  if (kind === 'places') return places(size, seconds * 0.4)
  const a = await still(kind, size)
  await part(a.data)
  const b = await crossing(kind, size, seconds)
  return { data: { world: { kind, size }, ...a.data, crossing: b.data }, errors: [...a.errors, ...b.errors] }
}
