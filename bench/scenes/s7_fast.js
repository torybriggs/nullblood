// Smelt in plain JavaScript with bit planes: the fastest that we found. It has the same digest as the game and as s7.js.
//
// One 32-bit integer holds one bit of 32 cells. The 16 integers of 32 cells are together in one cache line: 4 for the
// kind, 4 for the shade and 8 for the heat. One operation then works on 32 cells, so this is SIMD without SIMD.
// The kinds have new codes, so that a table lookup becomes some bit operations:
//
//   0000 air    0001 oil   0010 ash    0011 water   0100 sand   0101 ichor        the code is the weight
//   1001 fire   1010 smoke 1011 steam                                             a gas, as light as air
//   1100 earth  1101 gold  1110 stone  1111 marble                                never moves
//
// The three falls run together, two rows apart, and a word with no heat, no liquid or no gas skips that work.
// The storm has no powder, so this file has no rule for it. That saves some work here.
// The functions are long because V8 does not unroll a loop over planes.

const FALLS = 3, FLOWS = 5, NOISE = 4096, PATIENCE = 9
const CODE = [0, 14, 12, 4, 3, 1, 10, 9, 5, 13, 11, 15, 2, 0, 0, 0]
const KIND = [0, 5, 12, 4, 3, 8, 0, 0, 0, 7, 6, 10, 2, 9, 1, 11]
const LEAD = [1, 8, 1, 14, 2, 10, 0, 0, 0, 12, 2, 8, 1, 12, 1, 1]
const STONE = 1, SAND = 3, WATER = 4, OIL = 5, ICHOR = 8

const noise = new Uint8Array(NOISE + 64)
{
  let s = 2463534242
  for (let i = 0; i < noise.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; noise[i] = s >>> 11 }
}
/** For each start in the noise, the 32 answers to "is it less than the limit". */
const below = limit => Int32Array.from({ length: NOISE + 33 }, (_, o) => {
  let bits = 0
  for (let j = 0; j < 32; j++) if (noise[o + j] < limit) bits |= 1 << j
  return bits
})
const n90 = below(90), n150 = below(150), n200 = below(200), n220 = below(220), n255 = below(255)
const n130 = below(130), n170 = below(170), n190 = below(190)

/** `ws` is the number of words in a row. A chunk is 64 × 64 cells. `hot` has a bit for each cell that can have heat. */
let w, h, ws, cw, ch, tick
let planes, hot, wake, marked, liquid, water, open_, stand, vapor
const lead = new Int32Array(8)
export let moved = 0

/** `size` 1 is 1024 × 1024 cells, and 2 is 4096 × 1024. */
export function open(seed, size = 1) {
  w = size === 2 ? 4096 : 1024
  h = 1024
  ws = w / 32; cw = w / 64; ch = h / 64
  tick = 0
  planes = new Int32Array((h + 1) * ws * 16)
  hot = new Int32Array((h + 1) * ws)
  wake = new Uint8Array(cw * ch).fill(PATIENCE)
  marked = new Uint8Array(cw * ch)
  liquid = new Int32Array(ws + 1); water = new Int32Array(ws + 1); open_ = new Int32Array(ws + 1)
  stand = new Int32Array(ws + 1); vapor = new Int32Array(ws + 1)
  storm(seed)
}

function put(x, y, kind, shade, heat) {
  const p = (y * ws + (x >> 5)) << 4, value = CODE[kind] | shade | (heat << 8)
  for (let k = 0; k < 16; k++) planes[p + k] |= ((value >> k) & 1) << (x & 31)
  if (heat > 0) hot[p >> 4] |= 1 << (x & 31)
}

function storm(seed) {
  for (let x = 0; x < w; x++) { put(x, 0, STONE, 0, 0); put(x, h - 1, STONE, 0, 0) }
  for (let y = 1; y < h - 1; y++) { put(0, y, STONE, 0, 0); put(w - 1, y, STONE, 0, 0) }
  let s = (seed & 0xffff) + 77777
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5
    const curtain = (x >> 5) & 7, shift = ((y >> 7) * 37) % 50, full = (s & 255) < 128
    const grain = curtain === 1 ? WATER : curtain === 3 ? OIL : curtain === 5 ? ICHOR : SAND
    const ledge = y % 128 === 40 && x % 128 > 20 + shift && x % 128 < 45 + shift
    put(x, y, ledge ? STONE : full ? grain : 0, (s >>> 8) & 240, !ledge && full && grain === ICHOR ? 255 : 0)
  }
}

/** One step of the land, and the lowest rows go back to the top. */
export function step() {
  tick++
  marked.fill(0)
  sweep()
  for (let i = 0; i < wake.length; i++) if (wake[i] > 0) wake[i]--
  lift()
}

function sweep() {
  fall(0); fall(1); fall(0)
  let count = 0
  for (let y = 0; y < h - 1; y++) {
    if (y + 2 < h - 1) count += falls(y)
    else { if (y + 1 < h - 1) fall(y + 1); count += fall(y) }
    const lean = (tick + y) & 1, dice = roll(y, 1)
    count += lean === 0 ? slide0(y, dice) : slide1(y, dice)
    if (y > 0) flows(y)
    warm(y, lean, (tick + y) % 4 === 0)
  }
  moved = count
  for (let y = h - 2; y >= 0; y--) drift(y)
}

function lift() {
  const P = planes, H = hot
  for (let k = 0; k < FALLS; k++) for (let s = 0; s < ws; s++) {
    const p = ((1 + k) * ws + s) << 4, q = ((h - 1 - FALLS + k) * ws + s) << 4
    const m = (s === 0 ? -2 : -1) & (s === ws - 1 ? 0x7fffffff : -1)
    swap(p, q, m)
    const gold = P[q] & ~P[q + 1] & P[q + 2] & m
    if (gold === 0) continue
    P[q + 3] &= ~gold
    for (let i = 8; i < 16; i++) P[q + i] |= gold
    H[q >> 4] |= gold
  }
}

/** Wakes a chunk and its neighbours. Level 2 is a chunk with a gas. */
function mark(cx, cy, level) {
  marked[cy * cw + cx] = level
  for (let y = Math.max(cy - 1, 0); y < Math.min(cy + 2, ch); y++) {
    for (let x = Math.max(cx - 1, 0); x < Math.min(cx + 2, cw); x++) wake[y * cw + x] = PATIENCE
  }
}

function roll(y, salt) {
  let n = Math.imul(tick, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(salt, 0xc2b2ae3d)
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  return (n ^ (n >>> 12)) & 4095
}

function ones(x) {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}

/** The first fall at row y + 2, the second at y + 1 and the third at y, for all words of the row. */
function falls(y) {
  const P = planes, H = hot, W = wake, n = ws, row = n << 4
  const e0 = (y >> 6) * cw, e1 = ((y + 1) >> 6) * cw, e2 = ((y + 2) >> 6) * cw
  let count = 0
  for (let s = 0; s < n; s++) {
    const c = s >> 1
    if ((W[e0 + c] | W[e1 + c] | W[e2 + c]) === 0) continue
    const p = (y * n + s) << 4, q = p + row, r = q + row, u = r + row
    let a0 = P[p + 0], b0 = P[q + 0], c0 = P[r + 0], d0 = P[u + 0], x0 = 0
    let a1 = P[p + 1], b1 = P[q + 1], c1 = P[r + 1], d1 = P[u + 1], x1 = 0
    let a2 = P[p + 2], b2 = P[q + 2], c2 = P[r + 2], d2 = P[u + 2], x2 = 0
    let a3 = P[p + 3], b3 = P[q + 3], c3 = P[r + 3], d3 = P[u + 3], x3 = 0
      const t1 = ((c1 ^ c2) & c3) ^ c1
      const m1 = ~d3 & ((d2 & ~c2) | (~(d2 ^ c2) & ((d1 & ~t1) | (~(d1 ^ t1) & d0 & (c3 | ~c0)))))
    if (m1 !== 0) {
      x0 = (c0 ^ d0) & m1; c0 ^= x0; P[u + 0] = d0 ^ x0
      x1 = (c1 ^ d1) & m1; c1 ^= x1; P[u + 1] = d1 ^ x1
      x2 = (c2 ^ d2) & m1; c2 ^= x2; P[u + 2] = d2 ^ x2
      x3 = (c3 ^ d3) & m1; c3 ^= x3; P[u + 3] = d3 ^ x3
      if (marked[e2 + c] === 0) mark(c, (y + 2) >> 6, 1)
    }
      const v1 = ((b1 ^ b2) & b3) ^ b1
      const m2 = ~c3 & ((c2 & ~b2) | (~(c2 ^ b2) & ((c1 & ~v1) | (~(c1 ^ v1) & c0 & (b3 | ~b0)))))
    if (m2 !== 0) {
      x0 = (b0 ^ c0) & m2; b0 ^= x0; c0 ^= x0
      x1 = (b1 ^ c1) & m2; b1 ^= x1; c1 ^= x1
      x2 = (b2 ^ c2) & m2; b2 ^= x2; c2 ^= x2
      x3 = (b3 ^ c3) & m2; b3 ^= x3; c3 ^= x3
      if (marked[e1 + c] === 0) mark(c, (y + 1) >> 6, 1)
    }
      const w1 = ((a1 ^ a2) & a3) ^ a1
      const m3 = ~b3 & ((b2 & ~a2) | (~(b2 ^ a2) & ((b1 & ~w1) | (~(b1 ^ w1) & b0 & (a3 | ~a0)))))
    if (m3 !== 0) {
      x0 = (a0 ^ b0) & m3; P[p + 0] = a0 ^ x0; b0 ^= x0
      x1 = (a1 ^ b1) & m3; P[p + 1] = a1 ^ x1; b1 ^= x1
      x2 = (a2 ^ b2) & m3; P[p + 2] = a2 ^ x2; b2 ^= x2
      x3 = (a3 ^ b3) & m3; P[p + 3] = a3 ^ x3; b3 ^= x3
      if (marked[e0 + c] === 0) mark(c, y >> 6, 1)
      count += ones(m3)
    }
    if ((m1 | m2 | m3) === 0) continue
    P[q + 0] = b0; P[r + 0] = c0
    P[q + 1] = b1; P[r + 1] = c1
    P[q + 2] = b2; P[r + 2] = c2
    P[q + 3] = b3; P[r + 3] = c3
    let e = 0, f = 0, g = 0, h = 0, x = 0
    e = P[p + 4]; f = P[q + 4]; g = P[r + 4]; h = P[u + 4]; x = (g ^ h) & m1; g ^= x; P[u + 4] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 4] = g ^ x; x = (e ^ f) & m3; P[p + 4] = e ^ x; P[q + 4] = f ^ x
    e = P[p + 5]; f = P[q + 5]; g = P[r + 5]; h = P[u + 5]; x = (g ^ h) & m1; g ^= x; P[u + 5] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 5] = g ^ x; x = (e ^ f) & m3; P[p + 5] = e ^ x; P[q + 5] = f ^ x
    e = P[p + 6]; f = P[q + 6]; g = P[r + 6]; h = P[u + 6]; x = (g ^ h) & m1; g ^= x; P[u + 6] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 6] = g ^ x; x = (e ^ f) & m3; P[p + 6] = e ^ x; P[q + 6] = f ^ x
    e = P[p + 7]; f = P[q + 7]; g = P[r + 7]; h = P[u + 7]; x = (g ^ h) & m1; g ^= x; P[u + 7] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 7] = g ^ x; x = (e ^ f) & m3; P[p + 7] = e ^ x; P[q + 7] = f ^ x
    const i = p >> 4, j = i + n, k = j + n, l = k + n
    if ((H[i] | H[j] | H[k] | H[l]) === 0) continue
    e = H[i]; f = H[j]; g = H[k]; h = H[l]; x = (g ^ h) & m1; g ^= x; H[l] = h ^ x; x = (f ^ g) & m2; f ^= x; H[k] = g ^ x; x = (e ^ f) & m3; H[i] = e ^ x; H[j] = f ^ x
    e = P[p + 8]; f = P[q + 8]; g = P[r + 8]; h = P[u + 8]; x = (g ^ h) & m1; g ^= x; P[u + 8] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 8] = g ^ x; x = (e ^ f) & m3; P[p + 8] = e ^ x; P[q + 8] = f ^ x
    e = P[p + 9]; f = P[q + 9]; g = P[r + 9]; h = P[u + 9]; x = (g ^ h) & m1; g ^= x; P[u + 9] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 9] = g ^ x; x = (e ^ f) & m3; P[p + 9] = e ^ x; P[q + 9] = f ^ x
    e = P[p + 10]; f = P[q + 10]; g = P[r + 10]; h = P[u + 10]; x = (g ^ h) & m1; g ^= x; P[u + 10] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 10] = g ^ x; x = (e ^ f) & m3; P[p + 10] = e ^ x; P[q + 10] = f ^ x
    e = P[p + 11]; f = P[q + 11]; g = P[r + 11]; h = P[u + 11]; x = (g ^ h) & m1; g ^= x; P[u + 11] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 11] = g ^ x; x = (e ^ f) & m3; P[p + 11] = e ^ x; P[q + 11] = f ^ x
    e = P[p + 12]; f = P[q + 12]; g = P[r + 12]; h = P[u + 12]; x = (g ^ h) & m1; g ^= x; P[u + 12] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 12] = g ^ x; x = (e ^ f) & m3; P[p + 12] = e ^ x; P[q + 12] = f ^ x
    e = P[p + 13]; f = P[q + 13]; g = P[r + 13]; h = P[u + 13]; x = (g ^ h) & m1; g ^= x; P[u + 13] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 13] = g ^ x; x = (e ^ f) & m3; P[p + 13] = e ^ x; P[q + 13] = f ^ x
    e = P[p + 14]; f = P[q + 14]; g = P[r + 14]; h = P[u + 14]; x = (g ^ h) & m1; g ^= x; P[u + 14] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 14] = g ^ x; x = (e ^ f) & m3; P[p + 14] = e ^ x; P[q + 14] = f ^ x
    e = P[p + 15]; f = P[q + 15]; g = P[r + 15]; h = P[u + 15]; x = (g ^ h) & m1; g ^= x; P[u + 15] = h ^ x; x = (f ^ g) & m2; f ^= x; P[r + 15] = g ^ x; x = (e ^ f) & m3; P[p + 15] = e ^ x; P[q + 15] = f ^ x
  }
  return count
}

/** One fall at one row, for the rows at the two ends of the world. */
function fall(y) {
  const P = planes, n = ws, row = n << 4, cy = y >> 6
  let count = 0
  for (let s = 0; s < n; s++) {
    if (wake[cy * cw + (s >> 1)] === 0) continue
    const p = (y * n + s) << 4, q = p + row
    const a0 = P[p + 0], b0 = P[q + 0]
    const a1 = P[p + 1], b1 = P[q + 1]
    const a2 = P[p + 2], b2 = P[q + 2]
    const a3 = P[p + 3], b3 = P[q + 3]
      const t1 = ((a1 ^ a2) & a3) ^ a1
      const m = ~b3 & ((b2 & ~a2) | (~(b2 ^ a2) & ((b1 & ~t1) | (~(b1 ^ t1) & b0 & (a3 | ~a0)))))
    if (m === 0) continue
    if (marked[cy * cw + (s >> 1)] === 0) mark(s >> 1, cy, 1)
    count += ones(m)
    swap(p, q, m)
  }
  return count
}

/** Cells of the mask change places with the cells above them. */
function swap(p, q, m) {
  const P = planes, H = hot
  let x = 0
  x = (P[p + 0] ^ P[q + 0]) & m; P[p + 0] ^= x; P[q + 0] ^= x
  x = (P[p + 1] ^ P[q + 1]) & m; P[p + 1] ^= x; P[q + 1] ^= x
  x = (P[p + 2] ^ P[q + 2]) & m; P[p + 2] ^= x; P[q + 2] ^= x
  x = (P[p + 3] ^ P[q + 3]) & m; P[p + 3] ^= x; P[q + 3] ^= x
  x = (P[p + 4] ^ P[q + 4]) & m; P[p + 4] ^= x; P[q + 4] ^= x
  x = (P[p + 5] ^ P[q + 5]) & m; P[p + 5] ^= x; P[q + 5] ^= x
  x = (P[p + 6] ^ P[q + 6]) & m; P[p + 6] ^= x; P[q + 6] ^= x
  x = (P[p + 7] ^ P[q + 7]) & m; P[p + 7] ^= x; P[q + 7] ^= x
  const i = p >> 4, j = q >> 4
  if ((H[i] | H[j]) === 0) return
  x = (H[i] ^ H[j]) & m; H[i] ^= x; H[j] ^= x
  x = (P[p + 8] ^ P[q + 8]) & m; P[p + 8] ^= x; P[q + 8] ^= x
  x = (P[p + 9] ^ P[q + 9]) & m; P[p + 9] ^= x; P[q + 9] ^= x
  x = (P[p + 10] ^ P[q + 10]) & m; P[p + 10] ^= x; P[q + 10] ^= x
  x = (P[p + 11] ^ P[q + 11]) & m; P[p + 11] ^= x; P[q + 11] ^= x
  x = (P[p + 12] ^ P[q + 12]) & m; P[p + 12] ^= x; P[q + 12] ^= x
  x = (P[p + 13] ^ P[q + 13]) & m; P[p + 13] ^= x; P[q + 13] ^= x
  x = (P[p + 14] ^ P[q + 14]) & m; P[p + 14] ^= x; P[q + 14] ^= x
  x = (P[p + 15] ^ P[q + 15]) & m; P[p + 15] ^= x; P[q + 15] ^= x
}

/** Cell j of the word at p changes places with cell j + 1 of the word at q, for each j of the mask. */
function cross(p, q, m) {
  const P = planes, H = hot, i = p >> 4, j = q >> 4
  let v = 0, x = 0
  if (m >= 0) {
    v = P[q + 0]; x = (P[p + 0] ^ (v >>> 1)) & m; P[p + 0] ^= x; P[q + 0] = v ^ (x << 1)
    v = P[q + 1]; x = (P[p + 1] ^ (v >>> 1)) & m; P[p + 1] ^= x; P[q + 1] = v ^ (x << 1)
    v = P[q + 2]; x = (P[p + 2] ^ (v >>> 1)) & m; P[p + 2] ^= x; P[q + 2] = v ^ (x << 1)
    v = P[q + 3]; x = (P[p + 3] ^ (v >>> 1)) & m; P[p + 3] ^= x; P[q + 3] = v ^ (x << 1)
    v = P[q + 4]; x = (P[p + 4] ^ (v >>> 1)) & m; P[p + 4] ^= x; P[q + 4] = v ^ (x << 1)
    v = P[q + 5]; x = (P[p + 5] ^ (v >>> 1)) & m; P[p + 5] ^= x; P[q + 5] = v ^ (x << 1)
    v = P[q + 6]; x = (P[p + 6] ^ (v >>> 1)) & m; P[p + 6] ^= x; P[q + 6] = v ^ (x << 1)
    v = P[q + 7]; x = (P[p + 7] ^ (v >>> 1)) & m; P[p + 7] ^= x; P[q + 7] = v ^ (x << 1)
    if ((H[i] | H[j]) === 0) return
    v = H[j]; x = (H[i] ^ (v >>> 1)) & m; H[i] ^= x; H[j] = v ^ (x << 1)
    v = P[q + 8]; x = (P[p + 8] ^ (v >>> 1)) & m; P[p + 8] ^= x; P[q + 8] = v ^ (x << 1)
    v = P[q + 9]; x = (P[p + 9] ^ (v >>> 1)) & m; P[p + 9] ^= x; P[q + 9] = v ^ (x << 1)
    v = P[q + 10]; x = (P[p + 10] ^ (v >>> 1)) & m; P[p + 10] ^= x; P[q + 10] = v ^ (x << 1)
    v = P[q + 11]; x = (P[p + 11] ^ (v >>> 1)) & m; P[p + 11] ^= x; P[q + 11] = v ^ (x << 1)
    v = P[q + 12]; x = (P[p + 12] ^ (v >>> 1)) & m; P[p + 12] ^= x; P[q + 12] = v ^ (x << 1)
    v = P[q + 13]; x = (P[p + 13] ^ (v >>> 1)) & m; P[p + 13] ^= x; P[q + 13] = v ^ (x << 1)
    v = P[q + 14]; x = (P[p + 14] ^ (v >>> 1)) & m; P[p + 14] ^= x; P[q + 14] = v ^ (x << 1)
    v = P[q + 15]; x = (P[p + 15] ^ (v >>> 1)) & m; P[p + 15] ^= x; P[q + 15] = v ^ (x << 1)
    return
  }
  const t = q + 16
  v = P[q + 0]; x = (P[p + 0] ^ ((v >>> 1) | (P[t + 0] << 31))) & m; P[p + 0] ^= x; P[q + 0] = v ^ (x << 1); P[t + 0] ^= x >>> 31
  v = P[q + 1]; x = (P[p + 1] ^ ((v >>> 1) | (P[t + 1] << 31))) & m; P[p + 1] ^= x; P[q + 1] = v ^ (x << 1); P[t + 1] ^= x >>> 31
  v = P[q + 2]; x = (P[p + 2] ^ ((v >>> 1) | (P[t + 2] << 31))) & m; P[p + 2] ^= x; P[q + 2] = v ^ (x << 1); P[t + 2] ^= x >>> 31
  v = P[q + 3]; x = (P[p + 3] ^ ((v >>> 1) | (P[t + 3] << 31))) & m; P[p + 3] ^= x; P[q + 3] = v ^ (x << 1); P[t + 3] ^= x >>> 31
  v = P[q + 4]; x = (P[p + 4] ^ ((v >>> 1) | (P[t + 4] << 31))) & m; P[p + 4] ^= x; P[q + 4] = v ^ (x << 1); P[t + 4] ^= x >>> 31
  v = P[q + 5]; x = (P[p + 5] ^ ((v >>> 1) | (P[t + 5] << 31))) & m; P[p + 5] ^= x; P[q + 5] = v ^ (x << 1); P[t + 5] ^= x >>> 31
  v = P[q + 6]; x = (P[p + 6] ^ ((v >>> 1) | (P[t + 6] << 31))) & m; P[p + 6] ^= x; P[q + 6] = v ^ (x << 1); P[t + 6] ^= x >>> 31
  v = P[q + 7]; x = (P[p + 7] ^ ((v >>> 1) | (P[t + 7] << 31))) & m; P[p + 7] ^= x; P[q + 7] = v ^ (x << 1); P[t + 7] ^= x >>> 31
  if ((H[i] | H[j] | H[j + 1]) === 0) return
  v = H[j]; x = (H[i] ^ ((v >>> 1) | (H[j + 1] << 31))) & m; H[i] ^= x; H[j] = v ^ (x << 1); H[j + 1] ^= x >>> 31
  v = P[q + 8]; x = (P[p + 8] ^ ((v >>> 1) | (P[t + 8] << 31))) & m; P[p + 8] ^= x; P[q + 8] = v ^ (x << 1); P[t + 8] ^= x >>> 31
  v = P[q + 9]; x = (P[p + 9] ^ ((v >>> 1) | (P[t + 9] << 31))) & m; P[p + 9] ^= x; P[q + 9] = v ^ (x << 1); P[t + 9] ^= x >>> 31
  v = P[q + 10]; x = (P[p + 10] ^ ((v >>> 1) | (P[t + 10] << 31))) & m; P[p + 10] ^= x; P[q + 10] = v ^ (x << 1); P[t + 10] ^= x >>> 31
  v = P[q + 11]; x = (P[p + 11] ^ ((v >>> 1) | (P[t + 11] << 31))) & m; P[p + 11] ^= x; P[q + 11] = v ^ (x << 1); P[t + 11] ^= x >>> 31
  v = P[q + 12]; x = (P[p + 12] ^ ((v >>> 1) | (P[t + 12] << 31))) & m; P[p + 12] ^= x; P[q + 12] = v ^ (x << 1); P[t + 12] ^= x >>> 31
  v = P[q + 13]; x = (P[p + 13] ^ ((v >>> 1) | (P[t + 13] << 31))) & m; P[p + 13] ^= x; P[q + 13] = v ^ (x << 1); P[t + 13] ^= x >>> 31
  v = P[q + 14]; x = (P[p + 14] ^ ((v >>> 1) | (P[t + 14] << 31))) & m; P[p + 14] ^= x; P[q + 14] = v ^ (x << 1); P[t + 14] ^= x >>> 31
  v = P[q + 15]; x = (P[p + 15] ^ ((v >>> 1) | (P[t + 15] << 31))) & m; P[p + 15] ^= x; P[q + 15] = v ^ (x << 1); P[t + 15] ^= x >>> 31
}

/** Cell j changes places with cell j + 1 of the same word, for each j of the mask. */
function beside(p, m) {
  const P = planes, H = hot
  let v = 0, x = 0
  v = P[p + 0]; x = (v ^ (v >>> 1)) & m; P[p + 0] = v ^ x ^ (x << 1)
  v = P[p + 1]; x = (v ^ (v >>> 1)) & m; P[p + 1] = v ^ x ^ (x << 1)
  v = P[p + 2]; x = (v ^ (v >>> 1)) & m; P[p + 2] = v ^ x ^ (x << 1)
  v = P[p + 3]; x = (v ^ (v >>> 1)) & m; P[p + 3] = v ^ x ^ (x << 1)
  v = P[p + 4]; x = (v ^ (v >>> 1)) & m; P[p + 4] = v ^ x ^ (x << 1)
  v = P[p + 5]; x = (v ^ (v >>> 1)) & m; P[p + 5] = v ^ x ^ (x << 1)
  v = P[p + 6]; x = (v ^ (v >>> 1)) & m; P[p + 6] = v ^ x ^ (x << 1)
  v = P[p + 7]; x = (v ^ (v >>> 1)) & m; P[p + 7] = v ^ x ^ (x << 1)
  v = H[p >> 4]
  if (v === 0) return
  x = (v ^ (v >>> 1)) & m; H[p >> 4] = v ^ x ^ (x << 1)
  v = P[p + 8]; x = (v ^ (v >>> 1)) & m; P[p + 8] = v ^ x ^ (x << 1)
  v = P[p + 9]; x = (v ^ (v >>> 1)) & m; P[p + 9] = v ^ x ^ (x << 1)
  v = P[p + 10]; x = (v ^ (v >>> 1)) & m; P[p + 10] = v ^ x ^ (x << 1)
  v = P[p + 11]; x = (v ^ (v >>> 1)) & m; P[p + 11] = v ^ x ^ (x << 1)
  v = P[p + 12]; x = (v ^ (v >>> 1)) & m; P[p + 12] = v ^ x ^ (x << 1)
  v = P[p + 13]; x = (v ^ (v >>> 1)) & m; P[p + 13] = v ^ x ^ (x << 1)
  v = P[p + 14]; x = (v ^ (v >>> 1)) & m; P[p + 14] = v ^ x ^ (x << 1)
  v = P[p + 15]; x = (v ^ (v >>> 1)) & m; P[p + 15] = v ^ x ^ (x << 1)
}

/** The last cell of a word changes places with the first cell of the next word. */
function bridge(p) {
  const P = planes, H = hot, i = p >> 4
  for (let k = p; k < p + 16; k++) {
    const x = (P[k] >>> 31) ^ (P[k + 16] & 1)
    P[k] ^= x << 31; P[k + 16] ^= x
  }
  const x = (H[i] >>> 31) ^ (H[i + 1] & 1)
  H[i] ^= x << 31; H[i + 1] ^= x
}

/** Down the slope to the left. */
function slide0(y, dice) {
  const P = planes, n = ws, row = n << 4, near = (y >> 6) * cw
  let count = 0
  for (let s = 0; s < n; s++) {
    if (wake[near + (s >> 1)] === 0) continue
    const p = (y * n + s) << 4, q = p + row
    const b3 = (P[q + 3] >>> 1) | (P[q + 19] << 31)
    const b0 = (P[q + 0] >>> 1) | (P[q + 16] << 31)
    const b1 = (P[q + 1] >>> 1) | (P[q + 17] << 31)
    const b2 = (P[q + 2] >>> 1) | (P[q + 18] << 31)
    if ((~b3 & (b0 | b1 | b2)) === 0) continue
    const a0 = P[p + 0]
    const a1 = P[p + 1]
    const a2 = P[p + 2]
    const a3 = P[p + 3]
      const t1 = ((a1 ^ a2) & a3) ^ a1
      const can = ~b3 & ((b2 & ~a2) | (~(b2 ^ a2) & ((b1 & ~t1) | (~(b1 ^ t1) & b0 & (a3 | ~a0)))))
    if (can === 0) continue
    if (marked[near + (s >> 1)] === 0) mark(s >> 1, y >> 6, 1)
    const o = ((dice + (s >> 1) * 64) & 4095) + ((s & 1) << 5)
    const deep = n150[o] ^ ((n150[o] ^ n200[o]) & b0), wet = n90[o] ^ ((n90[o] ^ n255[o]) & b0)
    const low = n220[o] ^ ((n220[o] ^ wet) & b1), m = can & (low ^ ((low ^ deep) & b2))
    if (m === 0) continue
    count += ones(m)
    cross(p, q, m)
  }
  return count
}

/** Down the slope to the right. */
function slide1(y, dice) {
  const P = planes, n = ws, row = n << 4, near = (y >> 6) * cw
  let count = 0
  for (let s = 0; s < n; s++) {
    if (wake[near + (s >> 1)] === 0) continue
    const p = (y * n + s) << 4, q = p + row
    const b3 = P[q + 3]
    const b0 = P[q + 0]
    const b1 = P[q + 1]
    const b2 = P[q + 2]
    if ((~b3 & (b0 | b1 | b2)) === 0) continue
    const a0 = (P[p + 0] >>> 1) | (P[p + 16] << 31)
    const a1 = (P[p + 1] >>> 1) | (P[p + 17] << 31)
    const a2 = (P[p + 2] >>> 1) | (P[p + 18] << 31)
    const a3 = (P[p + 3] >>> 1) | (P[p + 19] << 31)
      const t1 = ((a1 ^ a2) & a3) ^ a1
      const can = ~b3 & ((b2 & ~a2) | (~(b2 ^ a2) & ((b1 & ~t1) | (~(b1 ^ t1) & b0 & (a3 | ~a0)))))
    if (can === 0) continue
    if (marked[near + (s >> 1)] === 0) mark(s >> 1, y >> 6, 1)
    const o = ((dice + (s >> 1) * 64) & 4095) + ((s & 1) << 5)
    const deep = n150[o] ^ ((n150[o] ^ n200[o]) & b0), wet = n90[o] ^ ((n90[o] ^ n255[o]) & b0)
    const low = n220[o] ^ ((n220[o] ^ wet) & b1), m = can & (low ^ ((low ^ deep) & b2))
    if (m === 0) continue
    count += ones(m)
    cross(q, p, m)
  }
  return count
}

/** Liquids that stand on something go to the side: five passes. The masks say which words have work. */
function flows(y) {
  const P = planes, n = ws, row = n << 4, near = (y >> 6) * cw
  const L = liquid, W = water, O = open_, S = stand
  let any = 0
  for (let s = 0; s < n; s++) {
    const p = (y * n + s) << 4, k0 = P[p], k3 = P[p + 3], l = k0 & ~k3
    L[s] = l
    if (l === 0 && any === 0) { O[s] = (k3 & ~P[p + 2]) | ~(k3 | P[p + 2] | P[p + 1] | k0); S[s] = 0; W[s] = 0; if (s + 1 < n) continue }
    any |= l
    const k1 = P[p + 1], k2 = P[p + 2], u = p - row
    W[s] = l & k1
    O[s] = (k3 & ~k2) | ~(k3 | k2 | k1 | k0)
    const u3 = P[u + 3], u2 = P[u + 2]
    S[s] = (u3 & u2) | (~u3 & (u2 | P[u + 1] | P[u]))
  }
  if (any === 0) return
  // A word before the first liquid can still get some from its right side, so it needs its floor.
  for (let s = 0; s < n && L[s] === 0; s++) {
    const u = ((y * n + s) << 4) - row, u3 = P[u + 3], u2 = P[u + 2]
    S[s] = (u3 & u2) | (~u3 & (u2 | P[u + 1] | P[u]))
  }
  for (let pass = 0; pass < FLOWS; pass++) {
    const Q = pass < 3 ? L : W
    if (((tick + pass) & 1) === 0) {
      for (let s = 0; s < n; s++) {
        const g = Q[s] & S[s]
        if (g === 0 || wake[near + (s >> 1)] === 0) continue
        const o = O[s], m = ((g & (o >>> 1)) | ((g >>> 1) & o)) & 0x55555555
        if (m === 0) continue
        side(s, m)
        beside((y * n + s) << 4, m)
        if (marked[near + (s >> 1)] === 0) mark(s >> 1, y >> 6, 1)
      }
    } else {
      let g = Q[0] & S[0]
      for (let s = 0; s < n; s++) {
        const next = Q[s + 1] & S[s + 1], o = O[s]
        const m = ((g & (o >>> 1)) | ((g >>> 1) & o)) & 0x2aaaaaaa
        const last = ((g >>> 31) & O[s + 1]) | ((o >>> 31) & next & 1)
        g = next
        if ((m | last) === 0 || wake[near + (s >> 1)] === 0) continue
        const p = (y * n + s) << 4
        if (m !== 0) { side(s, m); beside(p, m) }
        if (last !== 0) {
          let x = (L[s] >>> 31) ^ (L[s + 1] & 1); L[s] ^= x << 31; L[s + 1] ^= x
          x = (W[s] >>> 31) ^ (W[s + 1] & 1); W[s] ^= x << 31; W[s + 1] ^= x
          x = (O[s] >>> 31) ^ (O[s + 1] & 1); O[s] ^= x << 31; O[s + 1] ^= x
          bridge(p)
        }
        if (marked[near + (s >> 1)] === 0) mark(s >> 1, y >> 6, 1)
      }
    }
  }
}

function side(s, m) {
  let v = liquid[s], x = (v ^ (v >>> 1)) & m
  liquid[s] = v ^ x ^ (x << 1)
  v = water[s]; x = (v ^ (v >>> 1)) & m
  water[s] = v ^ x ^ (x << 1)
  v = open_[s]; x = (v ^ (v >>> 1)) & m
  open_[s] = v ^ x ^ (x << 1)
}

/** The most heat that each cell gives in one step, as four planes in `lead`. */
function leads(p, at) {
  const P = planes, k0 = P[p], k1 = P[p + 1], k2 = P[p + 2], k3 = P[p + 3]
  const l3 = k0 & ~(k2 & k1), l1 = (~k3 & (k2 | (k1 & k0))) | (k3 & ~k2 & ~k0)
  lead[at] = ~(l3 | l1); lead[at + 1] = l1; lead[at + 2] = k0 & (k1 ^ k3); lead[at + 3] = l3
}

/** Heat goes between each cell of the mask and the cell above it. */
function upward(p, q, mask) {
  const P = planes, T = lead
  const a0 = P[p + 8], b0 = P[q + 8]
  const a1 = P[p + 9], b1 = P[q + 9]
  const a2 = P[p + 10], b2 = P[q + 10]
  const a3 = P[p + 11], b3 = P[q + 11]
  const a4 = P[p + 12], b4 = P[q + 12]
  const a5 = P[p + 13], b5 = P[q + 13]
  const a6 = P[p + 14], b6 = P[q + 14]
  const a7 = P[p + 15], b7 = P[q + 15]
  leads(p, 0); leads(q, 4)
  let z = ~T[0] & T[4]
  z = (~T[1] & T[5]) | (~(T[1] ^ T[5]) & z)
  z = (~T[2] & T[6]) | (~(T[2] ^ T[6]) & z)
  z = (~T[3] & T[7]) | (~(T[3] ^ T[7]) & z)
  const m0 = T[4] ^ ((T[0] ^ T[4]) & z)
  const m1 = T[5] ^ ((T[1] ^ T[5]) & z)
  const m2 = T[6] ^ ((T[2] ^ T[6]) & z)
  const m3 = T[7] ^ ((T[3] ^ T[7]) & z)
  let x = a1 ^ b1, c = ~a0 & b0
  const s0 = a0 ^ b0, s1 = x ^ c
  c = (~a1 & b1) | (~x & c)
  x = a2 ^ b2; const s2 = x ^ c; c = (~a2 & b2) | (~x & c)
  x = a3 ^ b3; const s3 = x ^ c; c = (~a3 & b3) | (~x & c)
  x = a4 ^ b4; const s4 = x ^ c; c = (~a4 & b4) | (~x & c)
  x = a5 ^ b5; const s5 = x ^ c; c = (~a5 & b5) | (~x & c)
  x = a6 ^ b6; const s6 = x ^ c; c = (~a6 & b6) | (~x & c)
  x = a7 ^ b7; const s7 = x ^ c; c = (~a7 & b7) | (~x & c)
  const less = c
  c = less & ~(s0 | s1)
  x = s2 ^ less; const q0 = x ^ c; c &= x
  x = s3 ^ less; const q1 = x ^ c; c &= x
  x = s4 ^ less; const q2 = x ^ c; c &= x
  x = s5 ^ less; const q3 = x ^ c; c &= x
  x = s6 ^ less; const q4 = x ^ c; c &= x
  x = s7 ^ less; const q5 = x ^ c
  c = ~q0 & m0
  c = (~q1 & m1) | (~(q1 ^ m1) & c)
  c = (~q2 & m2) | (~(q2 ^ m2) & c)
  c = (~q3 & m3) | (~(q3 ^ m3) & c)
  c &= ~(q4 | q5)
  const d0 = (m0 ^ ((m0 ^ q0) & c)) & mask
  const d1 = (m1 ^ ((m1 ^ q1) & c)) & mask
  const d2 = (m2 ^ ((m2 ^ q2) & c)) & mask
  const d3 = (m3 ^ ((m3 ^ q3) & c)) & mask
  if ((d0 | d1 | d2 | d3) === 0) return
  const more = ~less
  x = a0 ^ d0; P[p + 8] = x; c = (a0 ^ more) & d0
  x = a1 ^ d1; P[p + 9] = x ^ c; c = ((a1 ^ more) & d1) | (c & (x ^ more))
  x = a2 ^ d2; P[p + 10] = x ^ c; c = ((a2 ^ more) & d2) | (c & (x ^ more))
  x = a3 ^ d3; P[p + 11] = x ^ c; c = ((a3 ^ more) & d3) | (c & (x ^ more))
  P[p + 12] = a4 ^ c; c &= a4 ^ more
  P[p + 13] = a5 ^ c; c &= a5 ^ more
  P[p + 14] = a6 ^ c; c &= a6 ^ more
  P[p + 15] = a7 ^ c
  x = b0 ^ d0; P[q + 8] = x; c = (b0 ^ less) & d0
  x = b1 ^ d1; P[q + 9] = x ^ c; c = ((b1 ^ less) & d1) | (c & (x ^ less))
  x = b2 ^ d2; P[q + 10] = x ^ c; c = ((b2 ^ less) & d2) | (c & (x ^ less))
  x = b3 ^ d3; P[q + 11] = x ^ c; c = ((b3 ^ less) & d3) | (c & (x ^ less))
  P[q + 12] = b4 ^ c; c &= b4 ^ less
  P[q + 13] = b5 ^ c; c &= b5 ^ less
  P[q + 14] = b6 ^ c; c &= b6 ^ less
  P[q + 15] = b7 ^ c
  hot[q >> 4] |= hot[p >> 4]
}

/** Heat goes between the cells of each pair (j, j + 1). The first j is even with `odd` 0. */
function sideways(p, odd) {
  const P = planes, T = lead
  let v0 = P[p + 8]
  let v1 = P[p + 9]
  let v2 = P[p + 10]
  let v3 = P[p + 11]
  let v4 = P[p + 12]
  let v5 = P[p + 13]
  let v6 = P[p + 14]
  let v7 = P[p + 15]
  leads(p, 0)
  if (odd !== 0) {
    leads(p + 16, 4)
    v0 = (v0 >>> 1) | (P[p + 24] << 31)
    v1 = (v1 >>> 1) | (P[p + 25] << 31)
    v2 = (v2 >>> 1) | (P[p + 26] << 31)
    v3 = (v3 >>> 1) | (P[p + 27] << 31)
    v4 = (v4 >>> 1) | (P[p + 28] << 31)
    v5 = (v5 >>> 1) | (P[p + 29] << 31)
    v6 = (v6 >>> 1) | (P[p + 30] << 31)
    v7 = (v7 >>> 1) | (P[p + 31] << 31)
    T[0] = (T[0] >>> 1) | (T[4] << 31)
    T[1] = (T[1] >>> 1) | (T[5] << 31)
    T[2] = (T[2] >>> 1) | (T[6] << 31)
    T[3] = (T[3] >>> 1) | (T[7] << 31)
  }
  const a0 = v0, b0 = v0 >>> 1
  const a1 = v1, b1 = v1 >>> 1
  const a2 = v2, b2 = v2 >>> 1
  const a3 = v3, b3 = v3 >>> 1
  const a4 = v4, b4 = v4 >>> 1
  const a5 = v5, b5 = v5 >>> 1
  const a6 = v6, b6 = v6 >>> 1
  const a7 = v7, b7 = v7 >>> 1
  const l0 = T[0], r0 = l0 >>> 1
  const l1 = T[1], r1 = l1 >>> 1
  const l2 = T[2], r2 = l2 >>> 1
  const l3 = T[3], r3 = l3 >>> 1
  let z = ~l0 & r0
  z = (~l1 & r1) | (~(l1 ^ r1) & z)
  z = (~l2 & r2) | (~(l2 ^ r2) & z)
  z = (~l3 & r3) | (~(l3 ^ r3) & z)
  const m0 = r0 ^ ((l0 ^ r0) & z)
  const m1 = r1 ^ ((l1 ^ r1) & z)
  const m2 = r2 ^ ((l2 ^ r2) & z)
  const m3 = r3 ^ ((l3 ^ r3) & z)
  let x = a1 ^ b1, c = ~a0 & b0
  const s0 = a0 ^ b0, s1 = x ^ c
  c = (~a1 & b1) | (~x & c)
  x = a2 ^ b2; const s2 = x ^ c; c = (~a2 & b2) | (~x & c)
  x = a3 ^ b3; const s3 = x ^ c; c = (~a3 & b3) | (~x & c)
  x = a4 ^ b4; const s4 = x ^ c; c = (~a4 & b4) | (~x & c)
  x = a5 ^ b5; const s5 = x ^ c; c = (~a5 & b5) | (~x & c)
  x = a6 ^ b6; const s6 = x ^ c; c = (~a6 & b6) | (~x & c)
  x = a7 ^ b7; const s7 = x ^ c; c = (~a7 & b7) | (~x & c)
  const less = c
  c = less & ~(s0 | s1)
  x = s2 ^ less; const q0 = x ^ c; c &= x
  x = s3 ^ less; const q1 = x ^ c; c &= x
  x = s4 ^ less; const q2 = x ^ c; c &= x
  x = s5 ^ less; const q3 = x ^ c; c &= x
  x = s6 ^ less; const q4 = x ^ c; c &= x
  x = s7 ^ less; const q5 = x ^ c
  c = ~q0 & m0
  c = (~q1 & m1) | (~(q1 ^ m1) & c)
  c = (~q2 & m2) | (~(q2 ^ m2) & c)
  c = (~q3 & m3) | (~(q3 ^ m3) & c)
  c &= ~(q4 | q5)
  let d0 = (m0 ^ ((m0 ^ q0) & c)) & 0x55555555; d0 |= d0 << 1
  let d1 = (m1 ^ ((m1 ^ q1) & c)) & 0x55555555; d1 |= d1 << 1
  let d2 = (m2 ^ ((m2 ^ q2) & c)) & 0x55555555; d2 |= d2 << 1
  let d3 = (m3 ^ ((m3 ^ q3) & c)) & 0x55555555; d3 |= d3 << 1
  if ((d0 | d1 | d2 | d3) === 0) return
  const gives = (~less & 0x55555555) | ((less & 0x55555555) << 1)
  x = v0 ^ d0; const w0 = x; c = (v0 ^ gives) & d0
  x = v1 ^ d1; const w1 = x ^ c; c = ((v1 ^ gives) & d1) | (c & (x ^ gives))
  x = v2 ^ d2; const w2 = x ^ c; c = ((v2 ^ gives) & d2) | (c & (x ^ gives))
  x = v3 ^ d3; const w3 = x ^ c; c = ((v3 ^ gives) & d3) | (c & (x ^ gives))
  const w4 = v4 ^ c; c &= v4 ^ gives
  const w5 = v5 ^ c; c &= v5 ^ gives
  const w6 = v6 ^ c; c &= v6 ^ gives
  const w7 = v7 ^ c
  if (odd === 0) {
    P[p + 8] = w0
    P[p + 9] = w1
    P[p + 10] = w2
    P[p + 11] = w3
    P[p + 12] = w4
    P[p + 13] = w5
    P[p + 14] = w6
    P[p + 15] = w7
  } else {
    P[p + 8] = (P[p + 8] & 1) | (w0 << 1); P[p + 24] = (P[p + 24] & -2) | (w0 >>> 31)
    P[p + 9] = (P[p + 9] & 1) | (w1 << 1); P[p + 25] = (P[p + 25] & -2) | (w1 >>> 31)
    P[p + 10] = (P[p + 10] & 1) | (w2 << 1); P[p + 26] = (P[p + 26] & -2) | (w2 >>> 31)
    P[p + 11] = (P[p + 11] & 1) | (w3 << 1); P[p + 27] = (P[p + 27] & -2) | (w3 >>> 31)
    P[p + 12] = (P[p + 12] & 1) | (w4 << 1); P[p + 28] = (P[p + 28] & -2) | (w4 >>> 31)
    P[p + 13] = (P[p + 13] & 1) | (w5 << 1); P[p + 29] = (P[p + 29] & -2) | (w5 >>> 31)
    P[p + 14] = (P[p + 14] & 1) | (w6 << 1); P[p + 30] = (P[p + 30] & -2) | (w6 >>> 31)
    P[p + 15] = (P[p + 15] & 1) | (w7 << 1); P[p + 31] = (P[p + 31] & -2) | (w7 >>> 31)
    hot[(p >> 4) + 1] |= 1
  }
}

/** Heat between one cell and the cell above it. */
function single(p, q, bit) {
  const P = planes
  let a = 0, b = 0
  for (let k = 7; k >= 0; k--) { a = (a << 1) | ((P[p + 8 + k] >>> bit) & 1); b = (b << 1) | ((P[q + 8 + k] >>> bit) & 1) }
  let d = (a > b ? a - b : b - a) >> 2
  if (d === 0) return
  let i = 0, j = 0
  for (let k = 3; k >= 0; k--) { i = (i << 1) | ((P[p + k] >>> bit) & 1); j = (j << 1) | ((P[q + k] >>> bit) & 1) }
  d = Math.min(d, LEAD[i], LEAD[j])
  const x = a ^ (a > b ? a - d : a + d), y = b ^ (a > b ? b + d : b - d)
  for (let k = 0; k < 8; k++) { P[p + 8 + k] ^= ((x >> k) & 1) << bit; P[q + 8 + k] ^= ((y >> k) & 1) << bit }
  hot[q >> 4] |= 1 << bit
}

/** Heat moves, and then each cell compares its heat with its limits. The words go from left to right. */
function warm(y, odd, cool) {
  const P = planes, H = hot, n = ws, row = n << 4, near = (y >> 6) * cw
  for (let s = 0; s < n; s++) {
    const p = (y * n + s) << 4, i = p >> 4, q = p + row
    let k0 = P[p], k1 = P[p + 1], k2 = P[p + 2], k3 = P[p + 3]
    const next = odd & H[i + 1]
    if ((H[i] | H[i + n] | next | (k3 & ~k2) | (~k3 & k2 & k0)) === 0 || wake[near + (s >> 1)] === 0) continue
    // In an odd row, the old kernel gives heat to the side before it gives heat up for each 16th cell.
    // The word before did this for cell 0. Cell 16 is alone here.
    if ((H[i] | H[i + n]) !== 0) upward(p, q, odd === 0 ? -1 : ~0x10000)
    if ((H[i] | H[i + n] | next) !== 0) {
      sideways(p, odd)
      if (odd !== 0) single(p, q, 16)
    }
    let h0 = P[p + 8]
    let h1 = P[p + 9]
    let h2 = P[p + 10]
    let h3 = P[p + 11]
    let h4 = P[p + 12]
    let h5 = P[p + 13]
    let h6 = P[p + 14]
    let h7 = P[p + 15]
    const low = k1 & k0, liquid = k0 & ~k3
    const boil = liquid & k1 & (h7 | (h6 & h5 & (h4 | (h3 & h2 & h1 & h0))))
    const burn = liquid & ~k2 & ~k1 & (h7 | (h6 & h5 & h4 & h3 & (h2 | h1 | h0)))
    const wall = k3 & k2 & ~k1
    const melt = wall & k0 & h7 & (h6 | h5 | h4 | (h3 & h2 & (h1 | h0)))
    const break_ = wall & ~k0 & h7 & h6 & (h5 | (h4 & h3))
    const set = liquid & k2 & ~(h7 | (h6 & (h5 | (h4 & h3 & (h2 | h1)))))
    const gas = k3 & ~k2
    const rain = gas & low & ~(h7 | h6 | (h5 & (h4 | h3)))
    const thin = gas & ~k0 & ~(h7 | h6 | h5 | (h4 & h3 & h2 & h1))
    const out = gas & ~k1 & ~(h7 | h6 | (h5 & h4 & h3 & h2))
    if ((boil | burn | melt | break_ | set | rain | thin | out) !== 0) {
      k3 ^= boil | burn | melt | set | rain | thin
      k2 ^= break_
      k1 ^= thin | out
      k0 ^= out | break_
      P[p] = k0; P[p + 1] = k1; P[p + 2] = k2; P[p + 3] = k3
      const z = burn & ~(h7 & h6 & h5 & h4 & h3 & (h2 | h1))
      if (z !== 0) {
        h7 |= z; h6 |= z; h5 |= z; h4 |= z; h3 |= z; h2 &= ~z; h1 |= z; h0 &= ~z
        P[p + 8] = h0
        P[p + 9] = h1
        P[p + 10] = h2
        P[p + 11] = h3
        P[p + 12] = h4
        P[p + 13] = h5
        P[p + 14] = h6
        P[p + 15] = h7
      }
      if (marked[near + (s >> 1)] === 0) mark(s >> 1, y >> 6, 1)
    }
    if ((k3 & ~k2) !== 0 && marked[near + (s >> 1)] < 2) mark(s >> 1, y >> 6, 2)
    let any = h0 | h1 | h2 | h3 | h4 | h5 | h6 | h7
    if (any !== 0) {
      if (marked[near + (s >> 1)] === 0) mark(s >> 1, y >> 6, 1)
      if (cool) {
        const air = ~(k0 | k1 | k2 | k3), smoke = k3 & ~k2 & ~k0, fire = k3 & ~k2 & ~k1
        const c0 = (k0 & (k3 | k2)) | (k3 & k2 & k1) | (~k3 & ~k2 & k1 & ~k0)
        const c1 = (~k2 & k1) | (k2 & ~k1 & ~k0) | (~k3 & ~k2 & ~k1 & k0)
        const c2 = air | smoke, c3 = air | fire
        let b = ~h0 & c0, x = 0
        h0 ^= c0
        x = h1 ^ c1; { const t = (~h1 & c1) | (~x & b); h1 = x ^ b; b = t }
        x = h2 ^ c2; { const t = (~h2 & c2) | (~x & b); h2 = x ^ b; b = t }
        x = h3 ^ c3; { const t = (~h3 & c3) | (~x & b); h3 = x ^ b; b = t }
        x = ~h4 & b; h4 ^= b; b = x
        x = ~h5 & b; h5 ^= b; b = x
        x = ~h6 & b; h6 ^= b; b = x
        x = ~h7 & b; h7 ^= b; b = x
        b = ~b
        h0 &= b; P[p + 8] = h0
        h1 &= b; P[p + 9] = h1
        h2 &= b; P[p + 10] = h2
        h3 &= b; P[p + 11] = h3
        h4 &= b; P[p + 12] = h4
        h5 &= b; P[p + 13] = h5
        h6 &= b; P[p + 14] = h6
        h7 &= b; P[p + 15] = h7
        any = h0 | h1 | h2 | h3 | h4 | h5 | h6 | h7
      }
    }
    H[i] = any
  }
}

/** Gas goes up, then up a slope, then to the side. The rows go from the top to the bottom. */
function drift(y) {
  const P = planes, n = ws, row = n << 4, G = vapor
  let any = 0
  for (let s = 0; s < n; s++) {
    const p = (y * n + s) << 4, g = P[p + 3] & ~P[p + 2]
    G[s] = g
    any |= g
  }
  if (any === 0) return
  const lean = (tick + y) & 1, one = roll(y, 2), two = roll(y, 3), three = roll(y, 4)
  for (let s = 0; s < n; s++) {
    const g = G[s]
    if (g === 0) continue
    const p = (y * n + s) << 4, q = p + row
    const m = g & chance(P[p], P[p + 1], one, s) & ~(P[q] | P[q + 1] | P[q + 2] | P[q + 3])
    if (m !== 0) { swap(p, q, m); G[s] = g & ~m }
  }
  for (let s = 0; s < n; s++) {
    const p = (y * n + s) << 4, q = p + row
    if (lean === 0) {
      const g = G[s]
      if (g === 0) continue
      const full = P[q] | P[q + 1] | P[q + 2] | P[q + 3], more = P[q + 16] | P[q + 17] | P[q + 18] | P[q + 19]
      const m = g & chance(P[p], P[p + 1], two, s) & ~((full >>> 1) | (more << 31))
      if (m !== 0) { cross(p, q, m); G[s] = g & ~m }
    } else {
      const g = (G[s] >>> 1) | (G[s + 1] << 31)
      if (g === 0) continue
      const m = g & chance((P[p] >>> 1) | (P[p + 16] << 31), (P[p + 1] >>> 1) | (P[p + 17] << 31), two, s) & ~(P[q] | P[q + 1] | P[q + 2] | P[q + 3])
      if (m !== 0) { cross(q, p, m); G[s] &= ~(m << 1); G[s + 1] &= ~(m >>> 31) }
    }
  }
  const odd = tick & 1
  for (let s = 0; s < n; s++) {
    const p = (y * n + s) << 4
    if (odd === 0) {
      const g = G[s]
      if (g === 0) continue
      const go = g & chance(P[p], P[p + 1], three, s), air = ~(P[p] | P[p + 1] | P[p + 2] | P[p + 3])
      const m = ((go & (air >>> 1)) | ((go >>> 1) & air)) & 0x55555555
      if (m !== 0) beside(p, m)
    } else {
      const g = (G[s] >>> 1) | (G[s + 1] << 31)
      if (g === 0) continue
      const go = g & chance((P[p] >>> 1) | (P[p + 16] << 31), (P[p + 1] >>> 1) | (P[p + 17] << 31), three, s)
      const air = ~(((P[p] | P[p + 1] | P[p + 2] | P[p + 3]) >>> 1) | ((P[p + 16] | P[p + 17] | P[p + 18] | P[p + 19]) << 31))
      const m = ((go & (air >>> 1)) | ((go >>> 1) & air)) & 0x55555555
      if (m === 0) continue
      const inside = (m & 0x3fffffff) << 1
      if (inside !== 0) beside(p, inside)
      if ((m & 0x40000000) !== 0) bridge(p)
    }
  }
}

/** The cells of a gas that go in this step, from the two low planes of their code. */
function chance(k0, k1, dice, s) {
  const o = ((dice + (s >> 1) * 64) & 4095) + ((s & 1) << 5)
  const light = n170[o] ^ ((n170[o] ^ n190[o]) & k1)
  return n130[o] ^ ((n130[o] ^ light) & k0)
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

/** Equal to `digest` in the state of the game. It first puts the planes back into bytes, and no step does this. */
export function hash() {
  const cells = new Uint8Array(w * h + 64), heats = new Uint8Array(w * h + 64)
  for (let i = 0; i < cells.length; i++) {
    const p = (i >> 5) << 4, bit = i & 31
    let v = 0
    for (let k = 15; k >= 0; k--) v = (v << 1) | ((planes[p + k] >>> bit) & 1)
    cells[i] = (v & 240) | KIND[v & 15]
    heats[i] = v >> 8
  }
  return String(digest(new Uint32Array(heats.buffer), digest(new Uint32Array(cells.buffer), tick)))
}
