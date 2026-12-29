// The proof of the rollback with the real module of a game: two instances and a false network between them.
// node tools/harness/duel-test.mjs [game] [seed] [ticks]. 100 ms of delay in each direction, 0 to 50 ms more, 5% lost, and the messages can pass each other.
// Then five hard cases, each for 1200 ticks. The two worlds must be equal in each one.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../lib/files.mjs'
import { openLink } from '../../host/duel.js'
import { hash, loadGame } from '../../host/wasm.js'

const [game = 'claim', seed = '1', count = '3600'] = process.argv.slice(2)
const TICKS = Number(count), DELAY = 6
const NORMAL = { jitter: 4, loss: 0.05 }
// `twice`: the part of the messages that comes two times. `cut`: no message comes. `hidden`: the second device does nothing. `every`: it has one frame in so many.
const HARD = {
  loss: { jitter: 4, loss: 0.3 },
  order: { jitter: 40, loss: 0, twice: 0.5 },
  cut: { jitter: 4, loss: 0.05, cut: [300, 420] },
  hidden: { jitter: 4, loss: 0.05, hidden: [300, 600] },
  all: { jitter: 20, loss: 0.3, twice: 0.3, cut: [300, 420], hidden: [500, 800], every: 2 },
}
const ROUNDS = 3 // The time of a step is its lowest in these runs, because a busy computer adds pauses.
let luck
const random = () => { luck = Math.imul(luck, 1103515245) + 12345 & 0x7fffffff; return luck / 0x7fffffff }

const bytes = readFileSync(join(root, 'dist', game, 'game.wasm'))

/** A finger that wanders and sometimes lifts. The two sides move in different ways. */
function finger(s, now) {
  if (now % 9 !== s.link.seat * 4) return
  s.x = Math.min(0.95, Math.max(0.05, s.x + (random() - 0.5) * 0.4))
  s.y = Math.min(0.95, Math.max(0.05, s.y + (random() - 0.5) * 0.4))
  s.g.pointer(1, s.x, s.y, 382, 580, random() > 0.08)
}

const within = (span, now) => span && now >= span[0] && now < span[1]

async function match(net, ticks) {
  luck = Number(seed) * 7919 + 1
  const sides = await Promise.all([0, 1].map(async (seat) => {
    const g = await loadGame(bytes, () => {})
    g.open(1, 1, [764, 1160, 2, 0, 0, 0, 0])
    return { g, link: openLink(g, seat, 77), box: [], tick: 0, x: 0.5, y: 0.5, worst: 0, times: [] }
  }))
  let lost = 0, sent = 0, longestText = 0

  for (let now = 0; ; now++) {
    if (now > ticks * 3) throw Error('the two sides did not come to the end')
    for (const [i, s] of sides.entries()) {
      for (const m of s.box) if (m.due <= now) s.link.take(m.text)
      s.box = s.box.filter((m) => m.due > now)
      if (i === 1 && now < 9) continue // The second device starts late.
      const every = i === 1 ? net.every ?? 1 : 1
      if (now % every || (i === 1 && within(net.hidden, now))) continue
      finger(s, now)
      const from = performance.now()
      if (s.tick < ticks) s.link.step(Math.min(every, ticks - s.tick)); else s.link.step(0)
      s.times.push(performance.now() - from)
      s.tick = s.link.report().tick
      const text = s.link.message()
      longestText = Math.max(longestText, text.length)
      sent++
      if (within(net.cut, now) || random() < net.loss) { lost++; continue }
      for (let copies = random() < (net.twice ?? 0) ? 2 : 1; copies > 0; copies--) sides[1 - i].box.push({ due: now + DELAY + Math.floor(random() * net.jitter), text })
    }
    if (sides.every((s) => s.link.report().settled === ticks)) break
  }
  return { sides, lost: lost / sent, longestText }
}

/** The final worlds and the worlds on the two screens. */
const worlds = (sides) => [...sides.map((s) => hash(s.link.report().firm)), ...sides.map((s) => hash(JSON.parse(s.g.state())))]
const same = (list) => list.every((h) => h === list[0])

const matches = []
for (let i = 0; i < ROUNDS; i++) matches.push(await match(NORMAL, TICKS))
const { sides, lost, longestText } = matches[0]
const reports = sides.map((s) => s.link.report())
const hashes = worlds(sides)
const slow = sides.flatMap((_, i) => sides[i].times.map((_, n) => Math.min(...matches.map((m) => m.sides[i].times[n])))).sort((a, b) => a - b)
const result = {
  ticks: TICKS, hash: hashes[0], equal: same(hashes), lost: +lost.toFixed(3), longestMessage: longestText,
  stats: reports.map((r) => r.stats), stepMs: { p50: +slow[slow.length >> 1].toFixed(4), p99: +slow[Math.floor(slow.length * 0.99)].toFixed(3), max: +slow.at(-1).toFixed(3) },
}
console.log(JSON.stringify(result))
if (!result.equal || reports.some((r) => r.stats.broken || !r.stats.fixes)) { console.error('the two worlds are different, or no guess was wrong'); process.exitCode = 1 }

for (const [name, net] of Object.entries(HARD)) {
  const { sides: pair } = await match(net, 1200)
  const stats = pair.map((s) => s.link.report().stats)
  if (same(worlds(pair)) && stats.every((r) => !r.broken && r.proofs >= 19 && r.longest <= 15)) continue
  console.error(`${name}: the two worlds are different, or the match was not correct`, JSON.stringify(stats))
  process.exitCode = 1
}
// A text that is no message changes nothing.
const before = JSON.stringify(sides[0].link.report())
for (const text of ['', '[', 'null', '{"length":4000000000}', '[]', '[1e99,-5,null,"a",{},7]', JSON.stringify(Array(8000).fill(4294967295))]) sides[0].link.take(text)
if (JSON.stringify(sides[0].link.report()) !== before) { console.error('a bad text changed the match'); process.exitCode = 1 }
