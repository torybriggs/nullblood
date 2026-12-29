// The time of a picture that stands still. The game is paused, and the page draws the same picture again and again.
import { percentiles } from './game.js'

const BATCHES = 3
const TARGET_MS = 50 // One batch.

/** ms for one picture. `redraw()` sends one picture, and `wait()` ends when the card has drawn all. It needs no timestamps. */
export async function time({ redraw, wait }) {
  const batch = async (n) => {
    const from = performance.now()
    for (let i = 0; i < n; i++) redraw()
    await wait()
    return (performance.now() - from) / n
  }
  await batch(1)
  const n = Math.max(2, Math.min(30, Math.round(TARGET_MS / await batch(2)))), list = []
  for (let i = 0; i < BATCHES; i++) list.push(await batch(n))
  return percentiles(list).p50
}
