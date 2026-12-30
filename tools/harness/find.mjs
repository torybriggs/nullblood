// Finds a tick for `tools/play --until` and `--against`, and tells what a tick did for `--explain`.
// Most games run thousands of ticks in a moment, so this looks at each tick from the start: the answer is the first one.
import { advance, nodeGame, segments } from './run.mjs'
import { changes, holds } from './replay.mjs'

const each = (events, ticks, from = 0) => segments(events, Array.from({ length: ticks - from + 1 }, (_, i) => from + i))

/** The first tick at which all conditions are true. */
export async function until(info, events, conditions) {
  const sim = await nodeGame(info)
  for (const part of each(events, info.ticks)) {
    const { snapshot, hash } = advance(part, sim)
    if (conditions.every((line) => holds(line, { ...snapshot, hash }))) return part.stop
  }
  throw Error(`"${conditions.join('; ')}" is not true in ticks 0 to ${info.ticks}`)
}

/** The first tick at which the game and another build of it have different states. */
export async function against(info, events, file) {
  const ours = await nodeGame(info), theirs = await nodeGame(info, { file })
  for (const part of each(events, info.ticks)) {
    const now = advance(part, ours), old = advance(part, theirs)
    if (now.hash !== old.hash) return { tick: part.stop, theirs: old.hash, ours: now.hash, changed: changes(old.snapshot, now.snapshot) }
  }
  return null
}

/** What changed in the tick before this one, the input that was down, and the last input changes. */
export async function explain(info, events, tick) {
  const sim = await nodeGame(info)
  const parts = [...each(events, tick, Math.max(0, tick - 1))]
  const all = parts.map((part) => advance(part, sim).snapshot)
  const { input, state } = all.at(-1)
  return {
    tick, seconds: +(tick / 60).toFixed(2), hash: sim.hash(),
    changed: all.length > 1 ? changes(all[0].state, state) : [],
    down: [...input.down, ...input.named.map((s) => `:${s.name}=${s.value}`), ...input.pointers.map((p) => `${p.mouse ? 'mouse' : 'finger'} ${p.id} at ${p.at.x.toFixed(2)},${p.at.y.toFixed(2)}`)],
    lastInput: events.filter((e) => e[0] < tick).slice(-4),
  }
}
