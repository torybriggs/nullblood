// The determinism test. The page and Node run this same file, so only the WebAssembly engine is different.

export const TICKS = 2000
const PART = 500

/** Input that depends on the tick only: a finger that moves, and two keys. */
function inputAt(tick, width, height) {
  const events = []
  const phase = tick % 120
  if (phase < 80 && phase % 4 === 0) events.push([1, ((tick * 7) % 64 + 32) / 128, ((tick * 5) % 64 + 48) / 128, width, height, true])
  if (phase === 80) events.push([1, 0.5, 0.5, width, height, false])
  if (tick % 200 === 90) events.push(['ArrowRight', true])
  if (tick % 200 === 150) events.push(['ArrowRight', false])
  if (tick % 100 === 20) events.push(['Space', true])
  if (tick % 100 === 30) events.push(['Space', false])
  return events
}

/** Runs the game with no GPU. The answer has the state hash after each 500 ticks. */
export async function truth(loadGame, bytes, { quality, screen, caps }) {
  const game = await loadGame(bytes, () => {})
  game.open(1, quality, screen, caps)
  const [width, height, scale] = screen
  const hashes = []
  let ms = 0
  for (let tick = 0; tick < TICKS;) {
    const from = performance.now()
    for (const end = tick + PART; tick < end; tick++) {
      for (const event of inputAt(tick, width / scale, height / scale)) {
        if (typeof event[0] === 'number') game.pointer(...event)
        else game.key(...event)
      }
      game.step(1)
    }
    ms += performance.now() - from
    hashes.push(game.hash())
    await new Promise((resolve) => setTimeout(resolve))
  }
  return { ticks: TICKS, hashes, stateHash: hashes.at(-1), stepsPerSecond: Math.round(TICKS * 1000 / ms) }
}
