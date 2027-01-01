// One run that stays open between commands: tools/session. Node holds the truth, with the time machine of host/past.js.
// Chrome only draws it. It opens at the first picture, follows the log of inputs, and closes again when nobody looks.
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { withPast } from '../../host/past.js'
import { changes, checkExpectations, holds } from '../harness/replay.mjs'
import { advance, nodeGame } from '../harness/run.mjs'
import { script } from '../harness/script.mjs'
import { openGame } from './browser.mjs'
import { DEVICES, root } from './files.mjs'
import { buildNow } from './live.mjs'
import { read, wasmOf } from './reports.mjs'

const LOOKS = 60 // The ticks that Chrome draws before a picture: the camera, the particles and the history of the pixels need them.
const CHROME_IDLE = 180_000

/** A share of the GPU, as `tools/shot` has it. The answer gives it back. */
async function shareGPU() {
  // The end of this process closes the pipe too. It is not stdin, because `tools/gpu` runs its command in the background.
  const lock = spawn(join(root, 'tools/gpu'), ['--share', '/bin/sh', '-c', 'echo ready; cat <&3'], { stdio: ['ignore', 'pipe', 'ignore', 'pipe'] })
  await new Promise((done, fail) => {
    lock.once('exit', (code) => fail(Error(`tools/gpu ended with ${code}`)))
    lock.stdout.on('data', (text) => { if (`${text}`.includes('ready')) done() })
  })
  return () => lock.stdio[3].end()
}

/** The screen of a device, as `game.open` takes it. */
function screenOf(device) {
  if (!DEVICES[device]) throw Error(`no device ${device}: use one of ${Object.keys(DEVICES).join(', ')}`)
  const [w, h, dpr] = DEVICES[device], scale = Math.min(2, dpr)
  return [w * scale, h * scale, scale, 0, 0, 0, 0]
}
const css = ([w, h, scale]) => ({ width: Math.round(w / scale), height: Math.round(h / scale) })

export async function createSession({ game, seed = 1, device = 'desktop', quality = device.startsWith('phone') ? 1 : 2, saved = '', report, built = false }) {
  const told = report && read(report)
  if (told) ({ log: { game, seed, quality, start: { saved } } } = told)
  const debug = told?.log.start.debug
  const folder = join(root, '.build/session', game), wasm = join(folder, 'game.wasm')
  mkdirSync(folder, { recursive: true })
  const take = (from) => copyFileSync(from, wasm) // A new build does not change a run that is open.
  if (told) take(wasmOf(told)); else { if (!built) await buildNow(game); take(join(root, 'dist', game, 'game.wasm')) }
  const start = { game, seed, quality, screen: told?.log.start.screen ?? screenOf(device), saved, debug }

  let sim = await nodeGame(start, { file: wasm, wrap: withPast })
  let chrome, idle
  let age = 0 // It changes when the past changes, so that Chrome starts the run again.
  const tick = () => sim.snapshot().tick
  const state = () => sim.snapshot().state
  const screen = () => sim.past.events().findLast((e) => e[1] === 'screen')?.[2] ?? start.screen
  const now = () => { const s = sim.snapshot(); return { tick: s.tick, hash: sim.hash(s) } }
  let tuned = false
  /** A trap ends the game. So the run goes back to the newest tick where the game still answers, and the next command works. */
  function recover() {
    const { end, first } = sim.past
    for (let to = end(), less = 1; ; to = Math.max(first(), to - less), less *= 2) {
      try { sim.past.seek(to); sim.past.resume(); break } catch (e) { if (!e.trap || to === first()) throw e }
    }
    age++
  }
  const alive = (act) => (command) => {
    try { return act(command) } catch (e) {
      if (e.trap) { recover(); e.message += `\nThe run is now at tick ${tick()}.` }
      throw e
    }
  }
  const cut = () => { sim.past.at = sim.past.events().length; sim.past.resume() } // No key or finger stays down.

  function go(to) {
    const before = state()
    const at = sim.past.seek(to), there = now() // `resume` sends a signal for the next tick, and it is not a part of this one.
    sim.past.resume()
    age++
    return { ...there, ...(at === to ? {} : { note: `the past starts at tick ${sim.past.first()}` }), changed: changes(before, state()) }
  }

  async function closeChrome() {
    clearTimeout(idle)
    const old = chrome
    chrome = undefined
    await (await old)?.browser.close()
  }

  const session = {
    /** The inputs of a play script, from now on. `until` stops at the first tick where all its conditions are true. */
    do({ text, until }) {
      const { ticks, events, expects } = script(text, device, game, Object.values(css(screen())))
      const before = state(), from = tick()
      let met
      if (until) {
        const lines = until.split(';').map((x) => x.trim()).filter(Boolean)
        for (let at = 0; at < ticks && !met; at++) {
          sim.step(1, events.filter((e) => e[0] === at).map((e) => e.slice(1)))
          met = lines.every((line) => holds(line, { hash: '', state: state() }))
        }
        cut()
      } else advance({ start: 0, stop: ticks, events }, { ...sim, draw: undefined })
      let failed
      try { checkExpectations(expects, { ...sim.snapshot(), hash: sim.hash() }) } catch (e) { failed = e.message }
      return { ...now(), ran: tick() - from, ...(until ? { met: !!met } : {}), ...(failed ? { failed } : {}), changed: changes(before, state()) }
    },
    /** All of the state, or one field such as `player.x`. */
    state({ field }) {
      const all = sim.state()
      return { ...now(), state: field ? field.split('.').reduce((s, k) => s?.[k], all) : all }
    },
    /** Another size in play: a turn of the phone, or a split screen. */
    screen({ device }) { sim.step(0, [['screen', screenOf(device)]]); return { ...now(), screen: screen().slice(0, 3) } },
    back: ({ ticks }) => go(tick() - ticks),
    to: ({ tick }) => go(tick),
    tune({ name, value }) { tuned = true; sim.tune(name, value); return { ...now(), tune: sim.state().tune } },
    /** A new build runs the same inputs to the same tick. `changed` is what the new code makes different. */
    async reload({ built }) {
      if (!built) await buildNow(game)
      take(join(root, 'dist', game, 'game.wasm'))
      const old = sim, stop = tick(), next = await nodeGame(start, { file: wasm, wrap: withPast })
      advance({ start: 0, stop, events: old.past.events() }, { ...next, draw: undefined })
      const before = state()
      sim = next
      age++
      await closeChrome()
      return { ...now(), changed: changes(before, state()) }
    },
    async look({ out }) {
      if (tuned && chrome && (await chrome).age !== age) await closeChrome() // `nullblood.reset` keeps the knobs.
      const from = performance.now(), stop = tick(), free = await shareGPU()
      try {
        chrome ??= openGame(game, { size: Object.values(css(start.screen)), scale: start.screen[2], file: wasm, query: `paused&seed=${seed}&quality=${quality}&scale=${start.screen[2]}` })
          .then((c) => ({ ...c, age: -1, tick: 0, at: 0 }))
        const c = await chrome.catch((e) => { chrome = undefined; throw e })
        const events = sim.past.events()
        if (c.age !== age) {
          await c.page.evaluate(([seed, start]) => nullblood.reset(seed, start), [seed, { screen: start.screen, saved, debug }])
          Object.assign(c, { age, tick: 0, at: 0 })
        }
        await c.page.evaluate(follow, { from: c.tick, stop, draw: Math.max(0, stop - LOOKS), events: events.slice(c.at) })
        Object.assign(c, { tick: stop, at: events.length })
        const [image, hash] = await c.page.evaluate(async () => [await nullblood.capture(), nullblood.hash()])
        const picture = out ?? join(folder, `${stop}.png`)
        writeFileSync(picture, Buffer.from(image.split(',')[1], 'base64'))
        const errors = c.errors.splice(0)
        return { ...now(), picture, ms: Math.round(performance.now() - from), ...(errors.length ? { errors } : {}), ...(hash === sim.hash() ? {} : { note: `Chrome has another state: ${hash}` }) }
      } finally {
        free()
        clearTimeout(idle)
        idle = setTimeout(closeChrome, CHROME_IDLE)
      }
    },
    /** The run as a file for `tools/play --replay`. */
    save({ out }) {
      const { hash, ...final } = { ...sim.snapshot(), hash: sim.hash() }
      writeFileSync(out, JSON.stringify({ version: 2, game, seed, quality, scale: start.screen[2], device, start: { screen: start.screen, saved, debug }, ticks: tick(), events: sim.past.events(), hash, final }) + '\n')
      return { ...now(), out }
    },
    close: closeChrome,
  }
  for (const name of ['do', 'state', 'screen', 'back', 'to', 'tune']) session[name] = alive(session[name])
  if (told) {
    advance({ start: 0, stop: told.log.ticks, events: told.log.events }, { ...sim, draw: undefined })
    cut()
  }
  return { ...session, first: { ...now(), game, screen: screen().slice(0, 3), quality, ...(told ? { note: told.note } : {}), state: state() } }
}

/** Runs in Chrome. Input that waits for the next tick is in the log too, with the tick of now. */
function follow({ from, stop, draw, events }) {
  let at = from
  const go = (to) => {
    if (at < draw) { const n = Math.min(to, draw) - at; if (n > 0) { nullblood.step(n); at += n } }
    for (; at < to; at++) { nullblood.step(1); nullblood.draw() }
  }
  for (const [tick, ...event] of events) { go(tick); nullblood.step(0, [event]) }
  go(stop)
}
