// Frame times of the live page, and the report of a session to `tools/serve`.

import { hasLeft, onLeave } from './leave.js'

const WINDOW = 600 // The latest frames in each number.
const LATE = 25 // ms. At 60 Hz, a longer interval means that the callback was late, or that it is missing.
const LOG = 40 // The latest late frames in the log.

export function createClock() {
  const intervals = [], work = [], late = []
  const marked = {} // For each mark: the frames that have it, and how many of them came late.
  let frames = 0, last = 0, marks = [], open = null, lateTaps = 0, scale = 0, sizes = 0
  const summary = (list) => {
    const s = list.toSorted((a, b) => a - b)
    return s.length ? { p50: s[Math.floor(s.length * 0.5)], p99: s[Math.floor(s.length * 0.99)], n: s.length } : undefined
  }
  /**
   * The late intervals, in two kinds. Safari runs a callback late after each tap, also on an empty page, and the next one
   * early. Such a pair takes the time of two frames, so no callback is missing. If the pair takes longer, a frame is lost.
   */
  const count = (frame) => {
    const { length } = intervals, end = (frames - 1) % WINDOW
    let lost = 0, pairs = 0
    for (let i = 0; i < length; i++) {
      if (intervals[i] <= LATE) continue
      const next = i === end ? frame : intervals[(i + 1) % length] // The latest interval has no next one yet.
      if (Math.round((intervals[i] + next) / frame) > 2) lost++; else pairs++
    }
    return { missedFrames: length ? lost / length : 0, latePairs: length ? pairs / length : 0 }
  }
  return {
    /** Runs one frame and measures it. `frame` gets the seconds since the previous one. */
    run(now, frame) {
      const from = performance.now()
      const ms = last ? now - last : 0
      if (last) intervals[(frames - 1) % WINDOW] = ms
      if (open) {
        open.next = ms
        if (open.ms + ms < 2 * LATE && open.marks.some((name) => name.startsWith('tap'))) lateTaps++
        open = null
      }
      if (ms > LATE) {
        open = { at: Math.round(now), ms, next: 0, lag: from - now, cpu: work[(frames - 1) % WINDOW], marks }
        late.push(open)
        if (late.length > LOG) late.shift()
      }
      if (marks.length) {
        if (last) for (const name of new Set(marks)) {
          const part = marked[name] ??= { frames: 0, late: 0 }
          part.frames++
          if (ms > LATE) part.late++
        }
        marks = []
      }
      frame(ms / 1000)
      work[frames % WINDOW] = performance.now() - from
      last = now
      frames++
    },
    /** Names something that occurs between two frames. A late frame lists the marks of its interval. */
    mark(name) { marks.push(name) },
    /** The part of the normal size of the 3D picture in this frame. */
    size(now) {
      if (scale && now !== scale) sizes++
      scale = now
    },
    /** Forgets the time of the last frame, so that a pause is not a late frame. */
    pause() { last = 0 },
    /**
     * `missedFrames` and `latePairs` are parts of the frames. `late` lists the latest of both: `at` is the page time,
     * `next` is the interval after it, `cpu` is the work of the frame before it, `lag` is how late the callback ran.
     * `lateTaps` counts the late frames of the session with a touch and an early frame after it: Safari makes them, not the game.
     * The other fields have them too.
     * `sizes` counts the changes of the size of the 3D picture.
     * `marked` counts the frames of the session with each mark, and the late ones of them.
     */
    summary() {
      const frameMs = summary(intervals)
      return { frames, frameMs, cpuMs: summary(work), ...count(frameMs?.p50), late: late.slice(), lateTaps, marked, sizes }
    },
  }
}

/**
 * Sends a record each 10 s and when the page goes away, or only then if `often` is false.
 * `inputs(known)` gives the records of the inputs after the first `known` (`visit.js`). They go before the sample, which has the state after them.
 * The server confirms them, so a part that is lost goes again.
 */
export function reportSession(address, sample, often, mark, inputs) {
  const session = crypto.randomUUID()
  const start = Date.now()
  let known = 0
  const text = (record) => JSON.stringify({ schema: 1, session, ...record })
  /** A part after a lost one does not count: both go again. */
  const keep = ({ from, to }) => { if (from <= known && to > known) known = to }
  const device = () => ({ source: 'device', playMinutes: (Date.now() - start) / 60000, ...sample() })
  /** At the end of the page only a beacon arrives. It has room for 64 KB. */
  const last = () => {
    if (often) for (const part of inputs(known)) if (navigator.sendBeacon(address, text(part))) keep(part)
    navigator.sendBeacon(address, text(device()))
  }
  const send = () => {
    const post = (record) => fetch(address, { method: 'POST', body: text(record) })
    for (const part of inputs(known)) post(part).then((answer) => { if (answer.ok) keep(part) }, () => {})
    post(device()).catch(() => {})
  }
  if (often) setInterval(() => { if (!document.hidden) { send(); mark('telemetry') } }, 10_000)
  document.addEventListener('visibilitychange', () => { if (document.hidden && !hasLeft()) last() })
  onLeave(last) // The last to register runs first: before the page gives back what this measures.
}
