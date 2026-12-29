// The rules of Smelt in plain JavaScript with typed arrays: the honest rival of games/smelt/land.blood.
// The same cells, the same order and the same digest after each step.
//
// What makes it fast: tables of 256 bytes, so that no lookup needs a mask, four cells of air or cold
// skipped with one 32-bit read, chunks that sleep, local names for the arrays,
// and no object in a step.

const SEG = 64
const FALLS = 3
const FLOWS = 5
const NOISE = 4096
const PATIENCE = 9
const OPEN = 20
const BUSY = 1
const GAS = 2
const STONE = 1, SAND = 3, WATER = 4, OIL = 5, ICHOR = 8, GOLD = 9
const KIND4 = 0x0f0f0f0f

const table = list => Uint8Array.from({ length: 256 }, (_, i) => list[i & 15])
const FALL = table([20, 0, 0, 120, 80, 60, 10, 10, 200, 0, 10, 0, 70, 0, 0, 0])
const BEAR = table([20, 255, 255, 120, 80, 60, 20, 20, 200, 255, 20, 255, 70, 255, 255, 255])
const SLIDE = table([0, 0, 0, 150, 255, 220, 0, 0, 200, 0, 0, 0, 90, 0, 0, 0])
const FLOW = table([0, 0, 0, 0, 5, 3, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0])
const RISE = table([0, 0, 0, 0, 0, 0, 130, 170, 0, 0, 190, 0, 0, 0, 0, 0])
const LEAD = table([1, 1, 1, 2, 14, 8, 2, 12, 10, 12, 8, 1, 1, 14, 0, 0])
const COOL = table([12, 1, 2, 2, 2, 2, 6, 9, 1, 1, 3, 1, 3, 1, 1, 1])
const HOT = table([255, 255, 215, 255, 110, 120, 255, 255, 255, 140, 255, 255, 255, 120, 255, 255])
const HOT_TO = table([0, 1, 7, 3, 10, 7, 6, 7, 8, 8, 10, 11, 12, 7, 14, 15])
const GIVE = table([0, 0, 170, 0, 110, 250, 0, 0, 0, 0, 0, 0, 0, 255, 0, 0])
const COLD = table([0, 0, 0, 0, 0, 0, 30, 60, 90, 0, 40, 0, 0, 0, 0, 0])
const COLD_TO = table([0, 1, 2, 3, 4, 5, 0, 6, 9, 9, 4, 11, 12, 13, 14, 15])

const noise = new Uint8Array(NOISE + SEG)
{
  let s = 2463534242
  for (let i = 0; i < noise.length; i++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5
    noise[i] = s >>> 11
  }
}

let w, h, cw, ch, tick
let cells, heats, cells4, heats4, wake, band, marked, gas
export let moved = 0

/** `size` 1 is 1024 × 1024 cells, and 2 is 4096 × 1024. */
export function open(seed, size = 1) {
  w = size === 2 ? 4096 : 1024
  h = 1024
  cw = w / SEG; ch = h / SEG
  tick = 0
  cells = new Uint8Array(w * h + SEG); cells4 = new Uint32Array(cells.buffer)
  heats = new Uint8Array(w * h + SEG); heats4 = new Uint32Array(heats.buffer)
  wake = new Uint8Array(cw * ch).fill(PATIENCE)
  band = new Uint8Array(ch).fill(PATIENCE)
  marked = new Uint8Array(cw * ch)
  gas = new Uint8Array(cw * ch).fill(1)
  for (let x = 0; x < w; x++) cells[x] = cells[(h - 1) * w + x] = STONE
  for (let y = 0; y < h; y++) cells[y * w] = cells[y * w + w - 1] = STONE
  storm(seed)
}

function storm(seed) {
  const cell = cells, heat = heats
  let s = (seed & 0xffff) + 77777
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5
    const shade = (s >>> 8) & 240
    const curtain = (x >> 5) & 7
    const grain = curtain === 1 ? WATER : curtain === 3 ? OIL : curtain === 5 ? ICHOR : SAND
    const full = (s & 255) < 128
    const shift = ((y >> 7) * 37) % 50
    const ledge = y % 128 === 40 && x % 128 > 20 + shift && x % 128 < 45 + shift
    const i = y * w + x
    cell[i] = shade | (ledge ? STONE : full ? grain : 0)
    heat[i] = !ledge && full && grain === ICHOR ? 255 : 0
  }
}

/** One step of the land, and the lowest rows go back to the top. */
export function step() {
  tick++
  marked.fill(0)
  sweep()
  for (let i = 0; i < wake.length; i++) if (wake[i] > 0) wake[i]--
  for (let i = 0; i < band.length; i++) if (band[i] > 0) band[i]--
  for (let i = 0; i < gas.length; i++) if (gas[i] > 0) gas[i]--
  lift()
}

function lift() {
  const cell = cells, heat = heats
  for (let k = 0; k < FALLS; k++) {
    const a = (1 + k) * w, b = (h - 1 - FALLS + k) * w
    for (let x = 1; x < w - 1; x++) {
      const i = a + x, j = b + x
      const c = cell[i], t = heat[i]
      cell[i] = cell[j]; heat[i] = heat[j]
      const kind = c & 15
      if (kind === ICHOR || kind === GOLD) { cell[j] = (c & 240) | ICHOR; heat[j] = 255 } else { cell[j] = c; heat[j] = t }
    }
  }
}

function mark(cx, cy, light) {
  const c = cy * cw + cx
  const level = light ? 2 : 1
  if (marked[c] >= level) return
  marked[c] = level
  const x0 = cx === 0 ? 0 : cx - 1, x1 = Math.min(cx + 2, cw)
  const y0 = cy === 0 ? 0 : cy - 1, y1 = Math.min(cy + 2, ch)
  for (let y = y0; y < y1; y++) {
    band[y] = PATIENCE
    for (let x = x0; x < x1; x++) {
      wake[y * cw + x] = PATIENCE
      if (light) gas[y * cw + x] = 2
    }
  }
}

function roll(y, salt) {
  let n = Math.imul(tick, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(salt, 0xc2b2ae3d)
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  return (n ^ (n >>> 12)) & 4095
}

function fall(lo, hi) {
  const cell = cells, heat = heats, cell4 = cells4
  let out = 0
  for (let i = 0; i < SEG; i += 4) {
    if ((cell4[(hi + i) >> 2] & KIND4) === 0) continue
    for (let j = i; j < i + 4; j++) {
      const b = cell[hi + j]
      const f = FALL[b]
      if (f <= OPEN) continue
      const a = cell[lo + j]
      if (f <= BEAR[a]) continue
      cell[lo + j] = b; cell[hi + j] = a
      const t = heat[lo + j]; heat[lo + j] = heat[hi + j]; heat[hi + j] = t
      out += 2
    }
  }
  return out === 0 ? 0 : out | BUSY
}

function slide(lo, hi, dice) {
  const cell = cells, heat = heats
  let out = 0
  for (let j = 0; j < SEG; j++) {
    const b = cell[hi + j]
    const f = FALL[b]
    if (f <= OPEN) continue
    const a = cell[lo + j]
    if (f <= BEAR[a]) continue
    out |= BUSY
    if (noise[dice + j] >= SLIDE[b]) continue
    cell[lo + j] = b; cell[hi + j] = a
    const t = heat[lo + j]; heat[lo + j] = heat[hi + j]; heat[hi + j] = t
    out += 2
  }
  return out
}

function flow(row, under, pass) {
  const cell = cells, heat = heats
  let out = 0
  for (let j = 0; j < SEG; j += 2) {
    const a = cell[row + j], b = cell[row + j + 1]
    if ((FLOW[a] | FLOW[b]) <= pass) continue
    if ((FLOW[a] > pass && BEAR[b] <= OPEN && BEAR[cell[under + j]] > OPEN) ||
        (FLOW[b] > pass && BEAR[a] <= OPEN && BEAR[cell[under + j + 1]] > OPEN)) {
      cell[row + j] = b; cell[row + j + 1] = a
      const t = heat[row + j]; heat[row + j] = heat[row + j + 1]; heat[row + j + 1] = t
      out = BUSY
    }
  }
  return out
}

function conduct(lo, hi, side) {
  const cell = cells, heat = heats, heat4 = heats4
  let out = 0
  for (let i = 0; i < SEG; i += 16) {
    for (let k = i; k < i + 16; k += 4) {
      if ((heat4[(lo + k) >> 2] | heat4[(hi + k) >> 2]) === 0) continue
      for (let j = k; j < k + 4; j++) {
        const a = heat[lo + j], b = heat[hi + j]
        let d = (a > b ? a - b : b - a) >> 2
        if (d === 0) continue
        const p = LEAD[cell[lo + j]], q = LEAD[cell[hi + j]]
        if (p < d) d = p
        if (q < d) d = q
        if (d === 0) continue
        if (a > b) { heat[lo + j] = a - d; heat[hi + j] = b + d } else { heat[lo + j] = a + d; heat[hi + j] = b - d }
        out = BUSY
      }
    }
    for (let j = side + i; j < side + i + 16; j += 2) {
      const a = heat[j], b = heat[j + 1]
      let d = (a > b ? a - b : b - a) >> 2
      if (d === 0) continue
      const p = LEAD[cell[j]], q = LEAD[cell[j + 1]]
      if (p < d) d = p
      if (q < d) d = q
      if (d === 0) continue
      if (a > b) { heat[j] = a - d; heat[j + 1] = b + d } else { heat[j] = a + d; heat[j + 1] = b - d }
      out = BUSY
    }
  }
  return out
}

function react(row, cool) {
  const cell = cells, heat = heats, cell4 = cells4, heat4 = heats4
  let out = 0
  for (let p = row; p < row + SEG; p++) {
    if ((p & 3) === 0 && heat4[p >> 2] === 0 && (cell4[p >> 2] & KIND4) === 0) { p += 3; continue }
    let v = cell[p], t = heat[p]
    if (t > HOT[v]) {
      if (GIVE[v] > t) t = GIVE[v]
      v = (v & 240) | HOT_TO[v]
      cell[p] = v; heat[p] = t
      out |= BUSY
    } else if (t < COLD[v]) {
      v = (v & 240) | COLD_TO[v]
      cell[p] = v
      out |= BUSY
    }
    if (RISE[v] !== 0) out |= GAS | BUSY
    if (t === 0) continue
    out |= BUSY
    if (cool) heat[p] = t > COOL[v] ? t - COOL[v] : 0
  }
  return out
}

function rise(lo, hi, dice) {
  const cell = cells, heat = heats
  for (let j = 0; j < SEG; j++) {
    const a = cell[lo + j]
    if (RISE[a] <= noise[dice + j]) continue
    const b = cell[hi + j]
    if ((b & 15) !== 0) continue
    cell[lo + j] = b; cell[hi + j] = a
    const t = heat[lo + j]; heat[lo + j] = heat[hi + j]; heat[hi + j] = t
  }
}

function waft(row, dice) {
  const cell = cells, heat = heats
  for (let j = 0; j < SEG; j += 2) {
    const a = cell[row + j], b = cell[row + j + 1]
    if ((RISE[a] > noise[dice + j] && (b & 15) === 0) || (RISE[b] > noise[dice + j + 1] && (a & 15) === 0)) {
      cell[row + j] = b; cell[row + j + 1] = a
      const t = heat[row + j]; heat[row + j] = heat[row + j + 1]; heat[row + j + 1] = t
    }
  }
}

function sweep() {
  for (let n = 1; n < FALLS; n++) {
    for (let y = 0; y < h - 1; y++) {
      const cy = y >> 6, row = y * w
      if (band[cy] === 0) continue
      for (let cx = 0; cx < cw; cx++) {
        if (wake[cy * cw + cx] === 0) continue
        const x = row + cx * SEG
        if (fall(x, x + w) !== 0) mark(cx, cy, false)
      }
    }
  }
  let count = 0
  for (let y = 0; y < h - 1; y++) {
    const cy = y >> 6, row = y * w, near = cy * cw
    if (band[cy] === 0) continue
    for (let cx = 0; cx < cw; cx++) {
      if (wake[near + cx] === 0) continue
      const x = row + cx * SEG
      const f = fall(x, x + w)
      count += f >> 1
      if (f !== 0) mark(cx, cy, false)
    }
    const lean = (tick + y) & 1
    const dice = roll(y, 1)
    for (let cx = 0; cx < cw; cx++) {
      if (wake[near + cx] === 0) continue
      const x = row + cx * SEG
      const f = slide(x + lean, x + w + 1 - lean, (dice + cx * SEG) % NOISE)
      count += f >> 1
      if (f !== 0) mark(cx, cy, false)
    }
    if (y > 0) for (let pass = 0; pass < FLOWS; pass++) {
      const odd = (tick + pass) & 1
      for (let cx = 0; cx < cw; cx++) {
        if (wake[near + cx] === 0) continue
        const x = row + cx * SEG + odd
        if (flow(x, x - w, pass) !== 0) mark(cx, cy, false)
      }
    }
    const cool = (tick + y) % 4 === 0
    for (let cx = 0; cx < cw; cx++) {
      if (wake[near + cx] === 0) continue
      const x = row + cx * SEG
      const c = conduct(x, x + w, x + lean)
      const f = react(x, cool)
      if ((c | f) !== 0) mark(cx, cy, (f & GAS) !== 0)
    }
  }
  moved = count
  for (let y = h - 2; y >= 0; y--) {
    const cy = y >> 6, row = y * w, near = cy * cw
    if (band[cy] === 0) continue
    const lean = (tick + y) & 1
    const one = roll(y, 2), two = roll(y, 3), three = roll(y, 4)
    for (let cx = 0; cx < cw; cx++) if (gas[near + cx] !== 0) rise(row + cx * SEG, row + cx * SEG + w, (one + cx * SEG) % NOISE)
    for (let cx = 0; cx < cw; cx++) if (gas[near + cx] !== 0) rise(row + cx * SEG + lean, row + cx * SEG + w + 1 - lean, (two + cx * SEG) % NOISE)
    for (let cx = 0; cx < cw; cx++) if (gas[near + cx] !== 0) waft(row + cx * SEG + (tick & 1), (three + cx * SEG) % NOISE)
  }
}

function digest(xs, n) {
  let a = n | 0, b = n ^ 0x9e3779b9, c = n ^ 0x7f4a7c15, d = n ^ 0x85ebca6b
  for (let i = 0; i < xs.length; i += 4) {
    a = Math.imul(a ^ xs[i], 16777619); b = Math.imul(b ^ xs[i + 1], 16777619)
    c = Math.imul(c ^ xs[i + 2], 16777619); d = Math.imul(d ^ xs[i + 3], 16777619)
  }
  let out = 2166136261
  for (const x of [a, b, c, d]) out = Math.imul(out ^ x ^ (x >>> 15), 16777619)
  return out >>> 0
}

/** Equal to `digest` in the state of the game after the same number of steps. */
export const hash = () => String(digest(heats4, digest(cells4, tick)))
