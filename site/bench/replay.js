// Plays a stored input in a real game, so that the measured frames show play and not a title.
// The input is not a real touch. So this cannot find frames that a touch makes late.

// Ticks that also draw before the measurement. Effects on the GPU need them, and the picture size needs time to find its value.
const WARM = 180
const plays = await (await fetch('plays.json')).json()
/** The part of a game to measure. A game with no stored play moves with no input. */
export const momentOf = (game) => plays[game] ?? { play: 'no input', from: 300, to: 480, events: [] }

/**
 * Runs the play in a game that is open with `?paused`. `start` goes to the moment with no drawing.
 * After that, one frame of the display runs the ticks that are due and draws, as the live page does.
 */
export function replay({ win, nullblood }, { events, from, to }) {
  let next = 0, tick = 0
  const step = (until) => {
    while (tick < until) {
      const input = []
      for (; events[next]?.[0] <= tick; next++) {
        const [, ...event] = events[next]
        if (typeof event[0] === 'number') { event[3] = win.innerWidth; event[4] = win.innerHeight }
        input.push(event)
      }
      const stop = Math.min(until, events[next]?.[0] ?? until)
      nullblood.step(stop - tick, input)
      tick = stop
    }
  }
  let started, base, last, loop = true
  const frame = (now) => {
    if (!loop) return
    started ??= now
    if (last) nullblood.pace?.(now - last) // The game can draw fewer pixels when frames come late, as in live play.
    last = now
    step(Math.min(to, base + Math.min(tick - base + 8, Math.floor((now - started) * 0.06 + 0.5))))
    nullblood.draw(0)
    if (tick < to) win.requestAnimationFrame(frame)
  }
  return {
    /** Goes to `from`. The ticks before the measurement also draw. */
    async start() {
      step(Math.max(0, from - WARM))
      base = tick
      win.requestAnimationFrame(frame)
      while (tick < from) await new Promise((resolve) => setTimeout(resolve, 8))
    },
    /** Goes to a tick as fast as it can. The last ticks also draw, so that effects over time are complete. */
    async draws(until) {
      step(Math.max(tick, until - WARM))
      while (tick < until) {
        step(tick + 1)
        nullblood.draw(0)
        if (tick % 4 === 0) await nullblood.idle()
      }
    },
    tick: () => tick,
    done: () => tick >= to,
    stop() { loop = false; step(to) },
  }
}
