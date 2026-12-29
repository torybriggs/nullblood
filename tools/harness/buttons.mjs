// The size of the touch buttons of a game, with no help from the game: it taps a grid of points, each from the same moment, and compares the state
// after the tap with the state without it. Points side by side with the same effect are one button. The effect of most points is no button.
// Only words, yes or no, and small whole numbers count as an effect, because a place in the world can depend on each pixel.
import { DEVICES } from '../lib/files.mjs'
import { CLOCK, leaves, open, play } from './hunt.mjs'

// A grid of 30 still meets each button of 30 px. It is for a game with slow rules.
const CLOSE = 20, WIDE = 30, SLOW = 4, LEAST = 14, HOLD = 2, AFTER = 4
/** The smallest size of a thing for a finger, in CSS pixels. */
export const FINGER = 44

/** The buttons at each moment: { tick, x, y, w, h, effect }. `moments` are ticks of the script. */
export async function buttons(game, text, device, moments) {
  const g = await open(game, device, 1), copies = []
  play(g, text, device, game, [], (tick) => { if (moments.some((m) => Math.abs(m - tick) < 5) && !copies.some((c) => Math.abs(c.tick - tick) < 5)) copies.push({ tick, bytes: g.copy() }) })
  return controls(g, DEVICES[device], copies)
}

/** The buttons of a game `g` in each of its copies: { tick, bytes }. */
export function controls(g, [width, height], copies) {
  const found = []
  const parts = (state) => [...leaves(state)].filter(([k, v]) => !CLOCK.test(k) && (typeof v !== 'number' || (Number.isInteger(v) && Math.abs(v) < 32)))
  for (const { tick, bytes } of copies) {
    /** The state after a tap, or after a finger that goes from the first point to the last one. */
    const run = (...points) => {
      g.back(bytes)
      for (const [x, y] of points) { g.pointer(9, x / width, y / height, width, height, true); g.step(HOLD) }
      if (!points.length) g.step(HOLD)
      for (const [x, y] of points.slice(-1)) g.pointer(9, x / width, y / height, width, height, false)
      g.step(AFTER)
      return parts(g.snapshot().state)
    }
    const from = performance.now()
    const calm = new Map(run())
    run([1, 1])
    const GRID = (performance.now() - from) / 2 > SLOW ? WIDE : CLOSE
    const effect = (...points) => run(...points).filter(([k, v]) => calm.get(k) !== v).map(([k, v]) => `${k} ${v}`).join(', ')
    const cols = Math.floor(width / GRID), rows = Math.floor(height / GRID), at = (c, r) => [(c + 0.5) * width / cols, (r + 0.5) * height / rows]
    const map = Array.from({ length: cols * rows }, (_, i) => effect(at(i % cols, Math.floor(i / cols))))
    const count = new Map()
    for (const e of map) count.set(e, (count.get(e) ?? 0) + 1)
    const ground = [...count].sort((a, b) => b[1] - a[1])[0][0]
    const done = new Set(), here = []
    for (let i = 0; i < map.length; i++) {
      if (done.has(i) || map[i] === ground || map[i] === '') continue
      const area = [i]
      done.add(i)
      for (const j of area) for (const [n, ok] of [[j - 1, j % cols], [j + 1, j % cols < cols - 1], [j - cols, j >= cols], [j + cols, j < map.length - cols]]) {
        if (ok && !done.has(n) && map[n] === map[i]) { done.add(n); area.push(n) }
      }
      // From the point nearest to the middle, find each edge to one pixel.
      const xs = area.map((j) => at(j % cols, 0)[0]), ys = area.map((j) => at(0, Math.floor(j / cols))[1])
      if (area.length < 0.6 * ((Math.max(...xs) - Math.min(...xs)) / (width / cols) + 1) * ((Math.max(...ys) - Math.min(...ys)) / (height / rows) + 1)) continue // Not the form of a button.
      const [mx, my] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
      const k = area.map((_, n) => n).sort((a, b) => Math.hypot(xs[a] - mx, ys[a] - my) - Math.hypot(xs[b] - mx, ys[b] - my))[0]
      const edge = (dx, dy, far) => {
        let inside = 0, out = far
        while (out - inside > 1) { const mid = (inside + out) / 2; if (effect([xs[k] + dx * mid, ys[k] + dy * mid]) === map[i]) inside = mid; else out = mid }
        return inside
      }
      const reach = (list, one) => Math.max(...list.map((v) => Math.abs(v - one))) + GRID
      const [l, r, t, b] = [edge(-1, 0, Math.min(xs[k], reach(xs, xs[k]))), edge(1, 0, Math.min(width - xs[k], reach(xs, xs[k]))), edge(0, -1, Math.min(ys[k], reach(ys, ys[k]))), edge(0, 1, Math.min(height - ys[k], reach(ys, ys[k])))]
      if (Math.min(l + r, t + b) < LEAST) continue // A border of two effects, or a place where a finger steers.
      here.push({ tick, x: xs[k] - l, y: ys[k] - t, w: l + r, h: t + b, effect: map[i] })
    }
    // The steps of a slider are one control: a finger that goes from one step to another gives the effect of the second one. A button does not follow.
    const middle = (b) => [b.x + b.w / 2, b.y + b.h / 2], level = (a, b) => Math.abs(a.y - b.y) < 3 && Math.abs(a.h - b.h) < 3
    for (let i = 0; i < here.length; i++) {
      const a = here[i], steps = here.filter((b) => b !== a && level(a, b) && effect(middle(a), middle(b)) === b.effect && effect(middle(b), middle(a)) === a.effect)
      if (!steps.length) continue
      const right = Math.max(...[a, ...steps].map((b) => b.x + b.w)), x = Math.min(...[a, ...steps].map((b) => b.x))
      found.push({ ...a, x, w: right - x, effect: `${a.effect.split(' ')[0]}, a slider` })
      for (const b of [a, ...steps]) here.splice(here.indexOf(b), 1)
      i--
    }
    found.push(...here)
  }
  return found
}
