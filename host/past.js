// The time machine of a game. It has no browser API, so the tools use it in Node too.
// It keeps a copy of the WebAssembly memory once a second, and each input event. To go to a tick, it puts the copy
// before that tick back and runs the ticks after it again. A tick is so fast that no person sees this work.
// The game does not know about it. Only `?rewind` loads this file.
import { applyInput, MOTION, releases } from './input.js'

const WORDS = 1024 // One page of a copy: 4 KiB.
const PAGE = WORDS * 4

/** A copy of some memory as a list of pages. A page that did not change is the same object as in the copy `before`. */
function copy(bytes, before = []) {
  const words = new Int32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2)
  const pages = new Array(Math.ceil(words.length / WORDS))
  for (let p = 0, from = 0; p < pages.length; p++, from += WORDS) {
    const old = before[p]
    const n = Math.min(WORDS, words.length - from)
    let i = old?.length === n ? 0 : -1
    if (i === 0) while (i < n && old[i] === words[from + i]) i++
    pages[p] = i === n ? old : words.slice(from, from + n)
  }
  return pages
}

/** The bytes of the pages in `pages` that are not in `others`. */
const own = (pages, others = []) => pages.reduce((sum, page, p) => sum + (page === others[p] ? 0 : page.length * 4), 0)

/**
 * The buffers that the game filled from the CPU. A renderer uploads a thing that does not move only one time, so after a
 * jump the GPU can hold a newer place of it. What a compute shader wrote is not here: such particles start from where they are.
 */
function createUploads(write) {
  const buffers = new Map() // For each buffer id: its bytes.
  return {
    keep(id, offset, bytes) {
      let to = buffers.get(id)
      if (!to || to.length < offset + bytes.length) {
        const more = new Uint8Array(Math.max(offset + bytes.length, (to?.length ?? 0) * 2)) // Many small uploads can make it longer.
        if (to) more.set(to)
        buffers.set(id, to = more)
      }
      to.set(bytes, offset)
    },
    /** A buffer that got too small gives its bytes to a larger one. */
    copied(from, at, to, offset, count) {
      if (buffers.has(from)) this.keep(to, offset, buffers.get(from).slice(at, at + count))
    },
    drop: (id) => buffers.delete(id),
    copy: (before) => new Map([...buffers].map(([id, bytes]) => [id, copy(bytes, before?.get(id))])),
    restore(copies) {
      for (const [id, pages] of copies) {
        const bytes = buffers.get(id)
        const words = new Int32Array(bytes.buffer)
        pages.forEach((page, p) => {
          const other = (word, i) => word !== words[p * WORDS + i]
          const first = page.findIndex(other)
          if (first < 0) return
          // Only from the first change to the last one: the rest of the page can have words of a compute shader.
          const part = page.slice(first, page.findLastIndex(other) + 1)
          words.set(part, p * WORDS + first)
          write(id, p * PAGE + first * 4, part)
        })
      }
    },
  }
}

/**
 * Gives a game with the same functions as `game` (of `loadGame`) and a `past`. `decoder` is the one of `gpu.js`, if there is a GPU.
 * `every` is the number of ticks between two copies. The oldest copies go away above `limit` bytes.
 */
export function withPast(game, { decoder, every = 60, limit = 96 << 20 } = {}) {
  const memory = () => game.exports.memory.buffer // Not kept: a game that lives again after a trap has a new one.
  const uploads = decoder && createUploads(decoder.write)
  let marks = [] // { tick, at: the number of events before it, pages, buffers }
  let log = [] // [tick, ...event], as in the recordings of tools/play.
  let size = 0
  let end = 0 // The newest tick that the past knows.
  let target = null // The tick on the screen while a person holds the bar.
  let broken = false // The GPU objects changed, so an old copy of the memory has wrong names for them.
  const stats = { cuts: 0, copyMs: 0, seekMs: 0 }

  function clear() {
    stats.cuts += marks.length > 0
    marks = []
    log = []
    size = 0
    broken = false
  }

  function mark() {
    const from = performance.now()
    const last = marks.at(-1)
    const m = { tick: game.ticks(), at: log.length, tuned: new Map(game.tuned), pages: copy(new Uint8Array(memory()), last?.pages), buffers: uploads?.copy(last?.buffers) }
    m.bytes = own(m.pages, last?.pages)
    for (const [id, pages] of m.buffers ?? []) m.bytes += own(pages, last?.buffers.get(id))
    marks.push(m)
    size += m.bytes
    while (size > limit && marks.length > 2) {
      const [old, next] = marks
      const kept = old.bytes - own(old.pages, next.pages) // Pages of the oldest copy that the next one still uses.
      next.bytes += kept
      size -= old.bytes - kept
      marks.shift()
    }
    stats.copyMs = Math.max(stats.copyMs, performance.now() - from)
  }

  /** After each frame: a copy, if one is due. */
  function keep() {
    if (broken) clear()
    end = game.ticks()
    if (!marks.length || end - marks.at(-1).tick >= every) mark()
  }

  /** With a GPU, the first copy comes after the first frame, which uploads what does not move. */
  function begin() {
    clear()
    end = game.ticks()
    if (!uploads) mark()
  }

  function run(ticks) {
    for (let left = ticks; left > 0;) {
      const n = Math.min(left, marks.length ? Math.max(1, marks.at(-1).tick + every - game.ticks()) : 1)
      game.step(n)
      keep()
      left -= n
    }
  }

  const first = () => marks[0]?.tick ?? game.ticks()

  /** Goes to a tick that the past knows. The later ticks stay known until `resume`. The answer is the tick. */
  function seek(tick) {
    const from = performance.now()
    const to = Math.max(first(), Math.min(end, Math.round(tick)))
    const m = marks.findLast((one) => one.tick <= to)
    if (!m) return to
    game.revive?.(m.pages.length * PAGE)
    const words = new Int32Array(memory())
    m.pages.forEach((page, p) => words.set(page, p * WORDS))
    uploads?.restore(m.buffers)
    game.tuned?.clear()
    for (const [name, value] of m.tuned) game.tuned.set(name, value)
    let i = m.at, t = m.tick
    past.quiet = true
    try {
      while (t < to) {
        while (log[i]?.[0] <= t) applyInput(game, log[i++].slice(1))
        const next = Math.min(to, log[i]?.[0] ?? to)
        game.step(next - t)
        t = next
      }
    } finally { past.quiet = false }
    past.at = i
    stats.seekMs = Math.max(stats.seekMs, performance.now() - from)
    return to
  }

  /** The game continues from the tick of the last `seek`. What came after it is gone, and no key or finger is down. */
  function resume() {
    const now = game.ticks()
    log.length = past.at
    marks = marks.filter((m) => m.tick <= now)
    size = marks.reduce((sum, m) => sum + m.bytes, 0)
    end = now
    target = null
    for (const event of releases(game.snapshot().input)) send(event.length === 2 ? 'key' : 'pointer', ...event)
  }

  function send(kind, ...event) {
    const answer = game[kind](...event) // The game can refuse a knob. Then the log does not have it.
    log.push([game.ticks(), ...event])
    return answer
  }

  const past = {
    /** True while old ticks run again. Their sounds must not play a second time. */
    quiet: false,
    at: 0,
    seek,
    resume,
    first,
    end: () => end,
    events: () => log,
    /** Shows a tick from now on, in place of play. `resume` ends it. */
    hold(tick) { target = tick },
    held: () => target !== null,
    stats: () => ({ ...stats, marks: marks.length, bytes: size, seconds: (end - first()) / 60 }),
    // The GPU side calls these.
    upload: (id, offset, bytes) => uploads?.keep(id, offset, bytes),
    copied: (...a) => uploads?.copied(...a),
    change(id) { broken = true; uploads?.drop(id) },
  }
  let shown = null
  return {
    ...game, past,
    get exports() { return game.exports },
    close() { game.close(); clear() },
    open(...a) { game.open(...a); begin() },
    recall(...a) { game.recall(...a); begin() },
    resize(...a) {
      game.resize(...a)
      if (uploads) clear() // The pictures of the old size are gone.
      else log.push([game.ticks(), 'screen', ...a])
    },
    result(...a) { if (!game.stopped?.()) { game.result(...a); broken = true } },
    frame(seconds) {
      if (target === null) { shown = null; game.frame(seconds); keep(); return }
      if (shown !== target) seek(shown = target)
      game.draw(0)
      if (broken) { clear(); end = game.ticks(); past.at = 0; mark() } // The other copies cannot draw any more.
    },
    step: run,
    // A motion adds up until the next tick. While the bar holds the game there is none, and `resume` cannot take it back.
    key(...a) { if (target === null || !MOTION.test(a[0])) return send('key', ...a) },
    pointer: (...a) => send('pointer', ...a),
    tune: (...a) => send('tune', ...a),
  }
}
