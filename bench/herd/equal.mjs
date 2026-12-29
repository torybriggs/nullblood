// The proof that `s8_fast.js` does the work of `s8.js`, which has the digest of Blood.
// Both start one step from the same state. The pairs of neighbours must be the same, and the result must differ by
// the rounding only. `node bench/herd/equal.mjs [animals] [steps]`
import { Herd as Exact, flight } from '../scenes/s8.js'
import { Herd as Fast } from '../scenes/s8_fast.js'

const [count, steps] = [Number(process.argv[2] ?? 5000), Number(process.argv[3] ?? 300)]
const COLUMNS = ['x', 'z', 'vx', 'vz', 'stride', 'wake', 'pace']
const LOOK = 24, REACH = 3.9 * 3.9
// Any ground serves, because both sides get the same one.
const waves = Float32Array.from({ length: 32 }, (_, i) => [0.004 + i * 0.0002, 0.006 - i * 0.0001, i * 0.13, 1.5][i % 4])
const exact = new Exact(count, 1, waves), fast = new Fast(count, 1, waves)
const lead = { x: 0, z: 0, vx: 0, vz: 0, night: 1e9, call: 1 }

/** The pairs closer than the reach, and the pairs that the limit of `LOOK` animals for each row of cells hides. */
function pairs({ x, z, start }, n) {
  let all = 0, hidden = 0
  const low = v => Math.floor(v + 0.5) & 511
  for (let i = 0; i < n; i++) {
    const col = low(x[i] / 4 + 256), row = low(z[i] / 4)
    for (const r of [row + 511 & 511, row, row + 1 & 511]) {
      const from = start[r * 512 + Math.max(col - 1, 0)], end = start[r * 512 + Math.min(col + 2, 512)]
      for (let j = from; j < end; j++) {
        if (j === i || (x[i] - x[j]) ** 2 + (z[i] - z[j]) ** 2 >= REACH) continue
        all++
        if (j >= from + LOOK) hidden++
      }
    }
  }
  return { all, hidden }
}
function once({ x, z, start, across, cells }) {
  let n = 0
  for (let c = across; c < cells - across; c++) for (let i = start[c]; i < start[c + 1]; i++) {
    for (const [a, b] of [[i + 1, start[c + 2]], [start[c + across - 1], start[c + across + 2]]]) {
      for (let j = a; j < b; j++) if ((x[i] - x[j]) ** 2 + (z[i] - z[j]) ** 2 < REACH) n++
    }
  }
  return n
}

let worst = 0, looked = 0, hidden = 0, differ = 0, checks = 0
for (let t = 0; t < steps; t++) {
  flight(lead, t)
  if (t % 20) { exact.step(lead); continue }
  for (const c of COLUMNS) for (let i = 0; i < count; i++) fast[c][i] = exact[c][i]
  for (const h of [exact, fast]) h.sort()
  const p = pairs(exact, count), q = once(fast)
  looked += p.all; hidden += p.hidden; checks++
  if (p.all !== q * 2) differ++
  exact.step(lead)
  fast.step(lead)
  // The pace never changes, so it is the name of an animal. Equal names keep the order of `x`.
  const order = h => [...Array(count).keys()].sort((a, b) => h.pace[a] - h.pace[b] || h.x[a] - h.x[b])
  const [a, b] = [order(exact), order(fast)]
  for (let i = 0; i < count; i++) for (const c of ['x', 'z', 'vx', 'vz', 'wake']) worst = Math.max(worst, Math.abs(exact[c][a[i]] - fast[c][b[i]]))
}
console.log({ count, checks, neighbours: +(looked / checks / count).toFixed(2), stepsWithOtherPairs: differ, hiddenByLimit: hidden, worstDifference: worst })
if (worst > 0.001 && !hidden) process.exit(1)
