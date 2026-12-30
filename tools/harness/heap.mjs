// Fails when a game asks for memory in its normal frames: node tools/harness/heap.mjs <game>
// It runs the built game with no browser: 10 s to warm up, then 60 s of ticks and pictures with a hand on the keys.
// Each 15 ticks it asks for the save, as the page does. The bytes of a save count, but its frame does not.
// `nullblood_heap_bytes` is the sum of all requests. It never goes down, so its growth is work for the allocator and not a loss of memory.
// Memory that the game keeps shows in the size of the wasm memory, and that must not grow at all.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEVICES, root } from '../lib/files.mjs'
import { loadGame } from '../../host/wasm.js'
import { noGpu } from '../lib/nogpu.mjs'

/** The limits: the part of the frames that can ask, and the MB in one minute. An exception says why. Make it smaller after a repair. */
const LIMIT = { frames: 0.01, mb: 0.5 }
const LIMITS = {
  heartstitch: { frames: 0.01, mb: 45 }, // It paints a full backdrop, 4 to 5 MB, when the view changes. All other frames ask for nothing.
}

const game = process.argv[2]
const FROM = 600, TO = FROM + 3600
const g = await loadGame(readFileSync(join(root, 'dist', game, 'game.wasm')), noGpu)
const [width, height] = DEVICES['phone-large-land']
g.open(1, 1, [width, height, 1, 0, 0, 0, 0])
g.draw(0)
const asked = () => Number(g.exports.nullblood_heap_bytes()), size = () => g.exports.memory.buffer.byteLength
const press = (code, tick, every, long) => { if (tick % every === 0) g.key(code, true); else if (tick % every === long) g.key(code, false) }
let memory = 0, frames = 0
const sum = { tick: 0, picture: 0, save: 0 }
for (let tick = 1; tick <= TO; tick++) {
  if (tick === FROM) memory = size()
  const a = asked()
  press('Space', tick, 90, 5)
  if (tick > 120) { press('KeyW', tick, 400, 300); press('ArrowRight', tick, 500, 400) }
  g.step(1)
  const b = asked()
  g.draw(0.5)
  const c = asked()
  if (tick % 15 === 0) g.keep()
  if (tick <= FROM) continue
  sum.tick += b - a
  sum.picture += c - b
  sum.save += asked() - c
  if (c > a) frames++
}
const part = frames / (TO - FROM), mb = (sum.tick + sum.picture + sum.save) / 1e6, grown = size() - memory
const limit = LIMITS[game] ?? LIMIT
const text = `${(part * 100).toFixed(1)} % of the frames ask, ${mb.toFixed(2)} MB in a minute (${Object.entries(sum).map(([k, v]) => `${k} ${(v / 1e6).toFixed(2)}`).join(', ')}), wasm memory ${(size() / 2 ** 20).toFixed(1)} MB, +${grown}`
if (part > limit.frames || mb > limit.mb || grown > 0) throw Error(`${game} asks for memory in its frames: ${text}. The limit is ${limit.frames * 100} % and ${limit.mb} MB. See skills/nullblood/references/performance.md`)
console.log(text)
