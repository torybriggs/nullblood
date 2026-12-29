// What each part of a 3D picture costs on this device. `labcost` is one still scene with a switch for each part.
// The plain picture is measured before and after each part, because a phone gets warm.
import { openGame, percentiles, round } from './game.js'
import { time } from './still.js'

const ROUNDS = 3
/** `on`: the switches. `of`: the number of equal layers, so the result is for one layer. */
const CASES = {
  'one layer of smoke': { on: { smoke: 8 }, of: 8 },
  'one solid sheet, nearer than the last': { on: { boards: 8 }, of: 8 },
  'one sheet of leaves with holes': { on: { leaves: 8 }, of: 8 },
  'one lamp': { on: { lamps: 1 } },
  'one lamp with a shadow': { on: { lamps: 1, dark: 1 } },
  'two lamps with shadows': { on: { lamps: 2, dark: 2 } },
  'one spot light with a shadow': { on: { spots: 1 } },
  'water': { on: { water: 1 } },
  'water with a real mirror': { on: { water: 2 } },
  'a second camera, small map': { on: { eye: 1 } },
  'a second camera, split screen': { on: { eye: 2 } },
  'a second camera, screen on a wall': { on: { eye: 3 } },
}

/** `costs` has ms more than the plain picture for each part: the middle of three rounds, the least and the most. */
export async function costs(quality) {
  const scale = Math.min(devicePixelRatio, 2)
  const session = await openGame('labcost', `seed=1&paused&pace=0&scale=${scale}&quality=${quality}`)
  try {
    const { nullblood, win } = session
    const game = { redraw: () => nullblood.draw(), wait: () => nullblood.idle() }
    /** Pictures before the measurement: a part can make pipelines or images in its first picture. */
    const turn = async (on, value) => {
      for (const [name, more] of Object.entries(on)) nullblood.tune(name, value ?? more)
      for (let i = 0; i < 3; i++) { nullblood.step(1); nullblood.draw() }
      await nullblood.settled
      await nullblood.idle()
    }
    await turn({})
    const lists = {}, plain = []
    for (let i = 0; i < ROUNDS; i++) {
      let before = await time(game)
      plain.push(before)
      for (const [name, { on, of = 1 }] of Object.entries(CASES)) {
        await turn(on)
        const full = await time(game)
        if (full < plain[0] / 5) throw Error(`${name}: the game drew no picture`) // It waits for a shader.
        await turn(on, 0)
        const after = await time(game)
        ;(lists[name] ??= []).push((full - (before + after) / 2) / of)
        plain.push(before = after)
      }
    }
    const { width, height } = win.document.querySelector('canvas')
    const middle = (list) => { const s = list.toSorted((a, b) => a - b); return { ms: round(s[s.length >> 1]), from: round(s[0]), to: round(s.at(-1)) } }
    return { data: { costs: Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, middle(list)])), plainMs: percentiles(plain), width, height }, errors: [...nullblood.errors] }
  } finally { await session.close() }
}
