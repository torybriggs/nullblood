// A checkpoint is the seed and the prefix of the event log. It owns no GPU state.
// Save at the midpoint. Resume in another instance, then compare with uninterrupted play.
import { plan, compare, checkExpectations } from './replay.mjs'
import { advance, nodeGame, segments } from './run.mjs'
import { withPast } from '../../host/past.js'

const [game, file, seed] = process.argv.slice(2) // tools/test runs each seed in its own process.
async function test(seed) {
  const { info, expects, events } = plan(game, { script: file, seed })
  const mid = Math.floor(info.ticks / 2)
  const [first, last] = segments(events, [mid, info.ticks])
  const before = await nodeGame(info)
  const checkpoint = JSON.stringify({ info, first, saved: advance(first, before).snapshot })
  const full = advance(last, before)
  if (seed === 1) checkExpectations(expects, { ...full.snapshot, hash: full.hash })
  const copy = JSON.parse(checkpoint)
  const after = await nodeGame(copy.info)
  compare(copy.saved, advance(copy.first, after).snapshot, 'Checkpoint')
  compare(full.snapshot, advance(last, after).snapshot, 'Continuation')
  if (seed === 1) await rewind(info, events)
  return full.hash
}

/** The time machine of the page must give the same state as straight play, at any tick and in any order. */
async function rewind(info, events) {
  const COUNT = 11, step = Math.max(1, Math.floor(Math.min(info.ticks, 1800) / COUNT))
  const stops = Array.from({ length: COUNT }, (_, i) => i * step)
  const straight = await nodeGame(info)
  const known = [...segments(events, stops)].map((part) => advance(part, straight).snapshot)
  const { past, ...sim } = await nodeGame(info, { wrap: (g) => withPast(g) })
  for (const part of segments(events, [stops.at(-1) + 1])) advance(part, sim)
  for (const [i] of stops.entries()) {
    const at = (i * 7 + 5) % COUNT
    if (stops[at] < past.first()) continue
    past.seek(stops[at])
    if (at < COUNT - 1) compare(known[at], sim.snapshot(), 'Rewind') // `advance` gives the last stop the input that waits for the next tick.
  }
}
try { console.log(await test(Number(seed))) }
catch (e) { console.error(e.message); process.exitCode = 1 }
