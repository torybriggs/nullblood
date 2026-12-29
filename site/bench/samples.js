// The time of one picture of a 3D game with 4 samples and with 1. The game does not change: a hook at the WebGPU interface takes the samples away.
import { openGame, percentiles } from './game.js'
import { hook } from './hooks.js'
import { time } from './still.js'
import { passes } from './where.js'

export const GAMES = ['gilt', 'aurochs', 'skein', 'afterglow']

/** One view of `game`: the first round, one second in. `single`: 1 sample. */
export async function samples(game, single) {
  let now
  const session = await openGame(game, `seed=1&paused&readback=1&pace=0&scale=${Math.min(devicePixelRatio, 2)}&quality=medium`, (win) => { now = hook(win, (code, label) => label, { single }) })
  try {
    const { nullblood, win } = session, canvas = win.document.querySelector('canvas'), still = { redraw: () => nullblood.draw(), wait: () => nullblood.idle() }
    Object.assign(win.frameElement.style, { width: `${win.innerWidth}px`, height: `${win.innerHeight}px`, pointerEvents: 'none' })
    await nullblood.settled
    for (const key of ['Enter', 'Space']) { nullblood.step(2, [[key, true]]); nullblood.step(20, [[key, false]]) }
    nullblood.step(60)
    // The clock of a GPU goes up slowly.
    for (const from = performance.now(); performance.now() - from < 1500;) await time(still)
    const list = []
    for (let i = 0; i < 5; i++) list.push(await time(still))
    return { data: { samples: now.samples, size: now.size, width: canvas.width, height: canvas.height, pictureMs: percentiles(list), passes: await passes(still, nullblood) }, errors: [...nullblood.errors] }
  } finally { await session.close() }
}
