// Where the time of one picture of Slumberfell goes on this device, in fixed views. The full picture is measured before and after each part, because
// the GPU of a phone changes its clock with the load and gets warm. A gain is not exact: without a near thing, the card paints the far things behind it.
import { createCalibration } from './calibration.js'
import { measure, openGame, percentiles, round } from './game.js'
import { hook } from './hooks.js'
import { time } from './still.js'
import { passes } from './where.js'

/** `[variant, text]` for each step of the page. The full picture comes again at the end, because a phone gets warm. */
export const STEPS = [['full', 'Slumberfell: the full picture'], ['parts', 'Slumberfell, part by part'], ['again', 'Slumberfell: the full picture, again']]

/** Each view goes on from the one before it. `photo` is a fixed camera of `games/slumberfell/look_photo.blood`. */
const VIEWS = {
  start: (nullblood) => { nullblood.step(1, [['Space', true]]); nullblood.step(60, [['Space', false]]) },
  wood: (nullblood) => nullblood.tune('photo', 6.5),
  hand: (nullblood) => nullblood.tune('photo', 14),
}

/** What each case leaves out: `hide` is a bit of `Land.hide`, and the others are hooks. */
const CASES = {
  'trees, all': { hide: 1 }, 'leaves': { draw: (p) => p === 'trees' }, 'ground': { hide: 2 }, 'grass': { hide: 8 }, 'haze as a pass of its own': { hide: 4 },
  'people, animals, stones, ruins': { draw: (p) => p === 'scene' || p === 'dense' }, 'water': { draw: (p) => p === 'water' }, 'sky': { draw: (p) => p === 'sky' },
  'shadow of the sun, all': { hide: 16 }, 'drawing of the shadow map': { pass: (l) => l === 'shadow' }, 'bodies and cloth on the GPU': { pass: (l) => l === 'skin' },
  'light of the sky': { pass: (l) => l === 'sky' }, 'lamps': { hide: 32 }, 'effects': { hide: 64 }, 'the Warden': { hide: 128 },
}
/** Real frames at the full size: the steps that are due, and one picture. */
async function live(session, seconds) {
  const { win, nullblood } = session
  let last, loop = true
  const frame = (now) => {
    if (!loop) return
    nullblood.step(Math.max(1, Math.min(4, Math.round((now - (last ?? now - 16)) * 0.06))))
    nullblood.draw()
    last = now
    win.requestAnimationFrame(frame)
  }
  win.requestAnimationFrame(frame)
  try {
    const { frameMs, cpuMs, gpuPassMs, calibrationMs } = await measure(session, seconds)
    return { frameMs, cpuMs, gpuMs: gpuPassMs.total, calibrationMs }
  } finally { loop = false }
}

/** The size of the first step, for all others: a turn of the phone between two of them changes nothing. */
let frame

/** `variant`: `parts` leaves out each part, and the others draw the full picture. `part(data)` sends what is ready. */
export async function slumberfell(variant, part) {
  const every = variant === 'parts'
  let now
  const session = await openGame('slumberfell', `seed=1&paused&readback=1&pace=0&scale=${Math.min(devicePixelRatio, 2)}&quality=medium`, (win) => {
    now = hook(win, (code, label) => label)
    // The game reads its size when it starts. A tap does not reach it.
    frame ??= { width: `${win.innerWidth}px`, height: `${win.innerHeight}px`, pointerEvents: 'none' }
    Object.assign(win.frameElement.style, frame)
  })
  try {
    const { nullblood, win, device } = session, views = {}
    const commit = await fetch('/slumberfell/commit.txt').then((r) => (r.ok ? r.text() : undefined))
    const game = { redraw: () => nullblood.draw(), wait: () => nullblood.idle() }
    const calibration = createCalibration(device)
    /** Pictures before a measurement: a part can make pipelines or images in its first one. */
    const turn = async ({ hide = 0, ...off } = {}) => {
      now.off = off
      nullblood.tune('hide', hide)
      for (let i = 0; i < 2; i++) { nullblood.step(1); nullblood.draw() }
      await nullblood.idle()
    }
    await nullblood.settled
    const canvas = win.document.querySelector('canvas')
    const data = () => ({ form: every ? undefined : 'full', build: commit?.trim(), views, passNames: [...now.passes], width: canvas.width, height: canvas.height })
    /** Goes to a view. A new view can wait for a shader, and then the game draws no picture. */
    const look = async (name, go) => {
      go(nullblood)
      for (let good = 0, tries = 0; good < 30; tries++) {
        if (tries > 600) throw Error(`${name}: the game drew no picture`)
        now.passes.clear()
        nullblood.step(1)
        nullblood.draw()
        if (now.passes.has('scene')) good++; else await new Promise((resolve) => setTimeout(resolve, 20))
        if (good % 5 === 0) await nullblood.idle()
      }
      await turn()
    }
    for (const [name, go] of Object.entries(VIEWS)) {
      await look(name, go)
      const row = views[name] = { size: now.size, allMs: [], gainMs: {} }
      // The clock of a GPU goes up slowly: the first numbers of a run were 4 times too high.
      if (Object.keys(views).length === 1) for (const from = performance.now(); performance.now() - from < 2000;) await time(game)
      let before = await time(game)
      row.allMs.push(before)
      calibration?.times.splice(0)
      for (let i = 0; i < 5; i++) await calibration?.run()
      row.calibrationMs = calibration && percentiles(calibration.times)
      const from = performance.now()
      for (let i = 0; i < 4; i++) nullblood.draw()
      row.cpuMs = round((performance.now() - from) / 4)
      await nullblood.idle()
      if (every) {
        for (const [part, off] of Object.entries(CASES)) {
          await turn(off)
          const without = await time(game)
          await turn()
          const after = await time(game)
          row.gainMs[part] = round((before + after) / 2 - without)
          row.allMs.push(before = after)
        }
        row.passes = await passes(game, nullblood)
        Object.assign(now, { seen: {}, draws: [] })
        nullblood.draw()
        row.draws = now.seen
        row.heavy = now.draws.map(([part, corners, copies]) => [part, corners, copies, Math.floor(corners / 3) * copies]).sort((a, b) => b[3] - a[3]).slice(0, 12)
        Object.assign(now, { seen: undefined, draws: undefined })
      }
      if (!every) {
        for (let i = 0; i < 2; i++) row.allMs.push(await time(game))
        row.passes = await passes(game, nullblood)
      }
      if (!every && name === 'start') row.live = await live(session, 2.5)
      row.allMs = percentiles(row.allMs)
      await part(data())
    }
    return { data: data(), errors: [...nullblood.errors] }
  } finally { await session.close() }
}
