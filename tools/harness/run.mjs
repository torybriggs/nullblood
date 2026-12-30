import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { root, DEVICES } from '../lib/files.mjs'
import { gpuLock } from '../lib/os.mjs'
import { applyInput } from '../../host/input.js'
import { loadGame } from '../../host/wasm.js'
import { noGpu } from '../lib/nogpu.mjs'

export function save(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
}

export function build(game, built = false) {
  if (!/^\w+$/.test(game) || !existsSync(join(root, 'games', game, 'package.blood'))) throw Error(`unknown game "${game}"`)
  const wasm = join(root, 'dist', game, 'game.wasm')
  if (built && !existsSync(wasm)) throw Error(`run tools/build ${game} first`)
  if (!built) {
    const result = spawnSync(join(root, 'tools/build'), [game], { stdio: ['ignore', 2, 2] })
    if (result.status !== 0) throw Error(`build failed for ${game}`)
  }
}

// A shell or test runner may already have the lock. Do not queue behind ourselves.
// `share`: a capture can run with other captures. A measurement needs the GPU alone.
export async function underGPU(extra = [], share = false) {
  const lock = gpuLock()
  const file = lock + '/pid'
  let holder
  try { holder = Number(readFileSync(file)) } catch (e) { if (e.code !== 'ENOENT') throw e }
  if (holder === process.ppid || (holder && holder === Number(process.env.ICHOR_GPU_PID))) return
  if (process.env.ICHOR_GPU_PID && existsSync(`${lock}/share/${process.env.ICHOR_GPU_PID}`)) return
  // A caller can pause with a full stdout pipe. Drain the child's report inside the lock
  // and pass it on only after tools/gpu has released the GPU.
  const r = spawnSync(join(root, 'tools/gpu'), [...(share ? [share === 'quiet' ? '--quiet' : '--share'] : []), ...process.argv, ...extra],
    { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 128 << 20 })
  if (r.error) throw r.error
  if (r.stdout.length) await new Promise(resolve => process.stdout.write(r.stdout, resolve))
  process.exit(r.status ?? 1)
}

/** `screen`, `saved` and `debug`, or the `start` of a recording with all three, start the game as a player had it. `wrap` can put something around the game of `loadGame`, such as the time machine of `host/past.js`. */
export async function nodeGame({ game, device, size, seed, quality, scale, start, screen = start?.screen, saved = start?.saved, debug = start?.debug ?? '' }, { file = join(root, 'dist', game, 'game.wasm'), wrap = (g) => g } = {}) {
  const [w, h] = size ?? DEVICES[device] ?? []
  const instance = wrap(await loadGame(readFileSync(file), noGpu))
  instance.open(seed, quality, screen ?? [Math.round(w * scale), Math.round(h * scale), scale, 0, 0, 0, 0], undefined, debug)
  if (debug) instance.draw(0) // The rows of the debug menu come from the first picture.
  if (saved) instance.recall(saved)
  return {
    step(n, events = []) {
      for (const event of events) applyInput(instance, event)
      instance.step(n)
    },
    state: () => ({ ...JSON.parse(instance.state()), tune: instance.knobs() }),
    rawState: instance.state,
    tune: instance.tune,
    snapshot: instance.snapshot,
    hash: instance.hash,
    past: instance.past,
  }
}

// This function also runs inside Chrome. Each segment ends at a requested tick.
export function advance({ start, stop, events, trace, initial }, sim = window.nullblood) {
  const samples = []
  let at = start, index = 0
  // The knobs of tick 0 belong to the start, so the first state and the first picture have them.
  if (initial) {
    const knobs = []
    while (events[index]?.[0] === 0 && events[index].length === 3 && typeof events[index][2] === 'number') knobs.push(events[index++].slice(1))
    if (knobs.length) sim.step(0, knobs)
  }
  if (trace && initial && stop > 0) samples.push(sim.snapshot())
  function changes() {
    const list = []
    while (events[index]?.[0] === at) list.push(events[index++].slice(1))
    return list
  }
  while (at < stop) {
    const input = changes()
    const next = sim.draw || trace ? at + 1 : events[index]?.[0] ?? stop
    if (next <= at || next > stop) throw Error('out-of-order events')
    sim.step(next - at, input)
    at = next
    if (trace && at < stop) samples.push(sim.snapshot())
    if (sim.draw && at < stop) sim.draw()
  }
  // A live log can end with input that is waiting for the next tick.
  if (index < events.length) sim.step(0, changes())
  const snapshot = sim.snapshot()
  if (trace) samples.push(snapshot)
  return { snapshot, hash: sim.hash(snapshot), samples }
}

export function* segments(events, stops, trace = false) {
  const knob = (e) => e?.[0] === 0 && e.length === 3 && typeof e[2] === 'number'
  let start = 0, index = 0, initial = true
  for (const stop of stops) {
    const from = index
    while (events[index]?.[0] < stop || (stop === stops.at(-1) && events[index]?.[0] === stop) || (stop === 0 && knob(events[index]))) index++
    yield { start, stop, events: events.slice(from, index), trace, initial }
    start = stop
    initial = false
  }
}
