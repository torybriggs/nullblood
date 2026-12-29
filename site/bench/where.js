// Where the time of one AFTERGLOW picture goes on this device. The game does not change: hooks at the WebGPU interface leave out
// draw calls or passes, one part at a time. The full picture is measured before and after each part, because a phone gets warm.
// A gain is not exact: without a near thing, the card paints the far things behind it.
import { openGame, percentiles, round } from './game.js'
import { hook } from './hooks.js'
import { PLACES, port, ride } from './rivals.js'
import { time } from './still.js'

const AT = PLACES.filter((p) => ['windfarm', 'finish'].includes(p.id))
const WARM = 90 // Frames that draw before a place, for the lamps and the fireworks.
const plays = (await (await fetch(new URL('plays.json', import.meta.url))).json()).afterglow?.rides

/** A text of the first lines of each look, and its part. A new look is `other` until it has a line here. */
const LOOKS = [
  ['let dawn = in.data.z', 'sky'], ['let wp = in.world', 'road and ground'], ['let size = in.data.zw', 'road and ground'], ['let tip = (*s).glow', 'grass'],
  ['smoothstep(0.24, 0.12, x)', 'weather'], ['let r = length(in.uv)', 'weather'], ['let q = in.uv * 2.0 - 1.0', 'haze'], ['far_amount(', 'far country'],
  ['1.3 * relight_front(', 'near things'], ['let id = i32(in.uv.x', 'near things'], ['let drive = code >> 6u', 'near things'],
  ['let wide = in.data.y', 'near cards'], ['let kind = floor(in.data.x)', 'particles'], ['let kind = code & 31u', 'machine glow'],
  ['dot(in.normal, in.view)', 'bike glow'], ['if (in.uv.y > 8.0)', 'bike glow'], ['Two sets of crossed spokes', 'bike glow'],
]
function partOf(code) {
  const look = /fn (?:surface|glow)_\d+\([^{]*\{([\s\S]{0,240})/.exec(code)
  return look ? LOOKS.find(([text]) => look[1].includes(text))?.[1] ?? 'other' : 'near things' // The material of the engine: posts and stones.
}

/** In `struct Frame` of engine/r3d/wgsl.blood: the number of shadow maps, and the number of lamps. */
const SHADOWS = 508, LAMPS = 648

/** What each case leaves out: `draw(part, blend)`, `pass(label)` and values of the frame that become 0. */
const CASES = {
  'shadow': { pass: (l) => l.includes('shadow'), zero: SHADOWS },
  'shadow maps, but not their reads': { pass: (l) => l.includes('shadow') },
  'light of the lamps': { zero: LAMPS },
  'bloom and beams': { pass: (l) => /bloom|beam|ray|glow/.test(l) },
  'sky': { draw: (p) => p === 'sky' },
  'far country': { draw: (p, blend) => p === 'far country' && !blend },
  'road and ground': { draw: (p, blend) => p === 'road and ground' && !blend },
  'grass': { draw: (p) => p === 'grass' },
  'near things': { draw: (p, blend) => p === 'near things' && !blend },
  'all blended things': { draw: (p, blend) => blend },
  'weather': { draw: (p) => p === 'weather' },
  'screen text': { pass: (l) => l === '2D HUD' },
  'all but sky and clear': { draw: (p) => p !== 'sky', pass: (l) => l !== 'scene' && !/finish|present/.test(l), zero: SHADOWS },
}
/** The time of each pass from the card itself. `steps`: how many different values came, because some browsers round them. */
export async function passes(game, nullblood) {
  const lists = {}
  for (let i = 0; i < 12; i++) {
    game.redraw()
    await game.wait()
    for (const [label, ms] of Object.entries(nullblood.perf().gpuMs ?? {})) (lists[label] ??= []).push(ms)
  }
  return Object.fromEntries(Object.entries(lists).map(([label, list]) => [label, { ms: percentiles(list).p50, steps: new Set(list).size }]))
}

/** `variant`: `parts`, `one-sample` or `half-size`. The last two need another start of the game. */
export async function where(quality, variant) {
  const scale = Math.min(devicePixelRatio, 2) / (variant === 'half-size' ? 2 : 1)
  let now
  const session = await openGame('afterglow', `seed=1&paused&readback=1&pace=0&scale=${scale}&quality=${quality}`, (win) => { now = hook(win, partOf, { single: variant === 'one-sample' }) })
  try {
    const { nullblood, win } = session, game = port(win), places = {}
    await nullblood.settled
    for (const place of AT) {
      await ride(game, place, plays, WARM)
      now.seen = {}
      game.redraw()
      await game.wait()
      const draws = now.seen
      now.seen = undefined
      const row = places[place.id] = { draws, passes: await passes(game, nullblood), allMs: [], withoutMs: {}, gainMs: {} }
      let before = await time(game)
      row.allMs.push(before)
      if (variant !== 'parts') continue
      for (const [name, off] of Object.entries(CASES)) {
        now.off = off
        const without = await time(game)
        now.off = {}
        const after = await time(game)
        row.withoutMs[name] = round(without)
        row.gainMs[name] = round((before + after) / 2 - without)
        row.allMs.push(before = after)
      }
    }
    const [width, height] = game.size()
    return { data: { where: variant, places: Object.fromEntries(Object.entries(places).map(([id, p]) => [id, { ...p, allMs: percentiles(p.allMs) }])), passNames: [...now.passes], width, height }, errors: [...nullblood.errors] }
  } finally { await session.close() }
}
