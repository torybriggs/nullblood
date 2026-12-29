#!/usr/bin/env node
// Makes the pictures of `labyard`: node games/labyard/art.mjs. All of them come from the code in this file.
// A surface is a function of (u, v) from 0 to 1 that repeats. It gives a height, a color and a roughness. The relief comes from the height.
import { execFileSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('assets/', import.meta.url))
const mix = (a, b, t) => a + (b - a) * t
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const sat = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const hex = (h) => [h >> 16 & 255, h >> 8 & 255, h & 255].map((x) => (x / 255) ** 2.2)
const mod = (a, n) => ((a % n) + n) % n
const hash = (x, y, k = 0) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k + 1, 2147483647 / 3 | 0)
  h = Math.imul(h ^ h >>> 13, 1274126177)
  h = Math.imul(h ^ h >>> 16, 2246822519)
  return ((h ^ h >>> 15) >>> 0) / 4294967296
}
/** Noise with `px` × `py` cells in the picture, from 0 to 1. */
const noise = (u, v, px, py = px, k = 0) => {
  const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y)
  const f = x - i, g = y - j, a = f * f * f * (f * (f * 6 - 15) + 10), b = g * g * g * (g * (g * 6 - 15) + 10)
  const at = (p, q) => hash(mod(p, px), mod(q, py), k)
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
}
const fbm = (u, v, px, py = px, octaves = 5, k = 0) => {
  let sum = 0, gain = 0.5, all = 0
  for (let o = 0; o < octaves; o++) { sum += gain * noise(u, v, px << o, py << o, k + o); all += gain; gain *= 0.5 }
  return sum / all
}
/** The nearest point of `n` × `n` cells: the distance to its border, and the number of its cell. */
const cells = (u, v, n, wild, k = 0) => {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
  let best = 9, bx = 0, by = 0, id = [0, 0]
  const near = []
  for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
    const ci = mod(i + p, n), cj = mod(j + q, n)
    const cx = i + p + 0.5 + (hash(ci, cj, k) - 0.5) * wild - x, cy = j + q + 0.5 + (hash(ci, cj, k + 1) - 0.5) * wild - y
    near.push([cx, cy])
    const d = Math.hypot(cx, cy)
    if (d < best) { best = d; bx = cx; by = cy; id = [ci, cj] }
  }
  let edge = 9
  for (const [cx, cy] of near) {
    const dx = cx - bx, dy = cy - by, l = Math.hypot(dx, dy)
    if (l > 1e-6) edge = Math.min(edge, ((cx + bx) * dx + (cy + by) * dy) / (2 * l))
  }
  return { edge, best, bx, by, id }
}

function crc(data) {
  let c = ~0
  for (const b of data) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0) }
  return ~c >>> 0
}
/** Writes a picture. `at(x, y)` gives bytes. */
function save(name, w, h, at, quality) {
  const alpha = at(0, 0).length === 4, n = alpha ? 4 : 3
  const raw = Buffer.alloc(h * (w * n + 1))
  for (let y = 0, i = 0; y < h; y++) { i++; for (let x = 0; x < w; x++) for (const b of at(x, y)) raw[i++] = Math.max(0, Math.min(255, Math.round(b))) }
  const part = (type, body) => {
    const out = Buffer.alloc(body.length + 12)
    out.writeUInt32BE(body.length, 0); out.write(type, 4); body.copy(out, 8); out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = alpha ? 6 : 2
  const png = `${OUT}${name}.png`
  writeFileSync(png, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]))
  execFileSync('cwebp', ['-quiet', '-q', String(quality), '-alpha_q', '100', '-m', '6', png, '-o', `${OUT}${name}.webp`])
  rmSync(png)
}
const encode = (c) => c.map((x) => 255 * sat(x) ** (1 / 2.2))

function surface(name, side, depth, f) {
  const all = []
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) all.push(f((x + 0.5) / side, (y + 0.5) / side))
  const get = (x, y) => all[mod(y, side) * side + mod(x, side)]
  save(name, side, side, (x, y) => encode(get(x, y).color), 82)
  save(`${name}-normal`, side, side, (x, y) => {
    const dx = (get(x + 1, y).height - get(x - 1, y).height) * depth, dy = (get(x, y + 1).height - get(x, y - 1).height) * depth
    const l = Math.hypot(dx, dy, 1)
    return [127.5 + 127.5 * -dx / l, 127.5 + 127.5 * dy / l, 127.5 + 127.5 / l]
  }, 88)
  save(`${name}-rough`, side >> 1, side >> 1, (x, y) => {
    const s = get(x * 2, y * 2)
    return [255 * sat(s.shade), 255 * sat(s.rough), 0]
  }, 75)
}

// Round stones with moss between them.
const STONES = [0x8d8478, 0x6f6b69, 0xa08a6c, 0x59606a, 0x94735a, 0x7b7f7c].map(hex)
surface('cobble', 1024, 60, (u, v) => {
  const bu = u + (noise(u, v, 24, 24, 3) - 0.5) * 0.012, bv = v + (noise(u, v, 24, 24, 5) - 0.5) * 0.012
  const c = cells(bu, bv, 8, 0.62)
  const kind = hash(...c.id, 7), high = hash(...c.id, 8)
  const t = 1 - sat((c.edge - 0.03) / 0.4), dome = Math.sqrt(1 - t * t) * smooth(0.02, 0.09, c.edge)
  const grain = fbm(u, v, 32, 32, 4, 20), pits = smooth(0.6, 0.74, fbm(u, v, 48, 48, 3, 31))
  const stone = 0.4 + dome * (0.44 + 0.12 * high) + (grain - 0.5) * 0.09 - pits * 0.025 + (c.bx * (high - 0.5) + c.by * (kind - 0.5)) * 0.16 * dome
  const wild = fbm(u, v, 5, 5, 4, 40)
  const moss = 0.42 + 0.16 * fbm(u, v, 40, 40, 3, 50) + 0.18 * smooth(0.42, 0.68, wild)
  const green = smooth(-0.03, 0.05, moss - stone)
  const base = STONES[Math.floor(kind * STONES.length)]
  let color = mix3(base, base.map((x) => x * 0.5), sat((0.55 - grain) * 2.6)).map((x) => x * (0.72 + 0.5 * high) * (0.65 + 0.35 * dome))
  color = mix3(color, [0.55, 0.52, 0.44], smooth(0.6, 0.78, fbm(u, v, 14, 14, 4, 61)) * 0.5 * dome) // Lichen.
  const tuft = fbm(u + (grain - 0.5) * 0.02, v, 70, 70, 3, 70)
  color = mix3(color, mix3(hex(0x262c14), hex(0x74803a), sat(tuft * 1.7 - 0.35) * smooth(0.3, 0.7, wild + 0.1)), green)
  return { height: Math.max(stone, moss + tuft * 0.09), color, rough: mix(mix(0.62, 0.42, dome * high) + pits * 0.2, 0.97, green), shade: mix(0.35, 1, smooth(0.0, 0.16, c.edge)) }
})

// Old bricks. White plaster stays on a part of them.
const BRICKS = [0xa5502f, 0x8a3b26, 0xb8683f, 0x74382c, 0xc08055, 0x93482f].map(hex)
surface('brick', 1024, 46, (u, v) => {
  const rows = 14, across = 6
  const wu = u + (fbm(u, v, 10, 10, 3, 3) - 0.5) * 0.012, wv = v + (fbm(u, v, 10, 10, 3, 9) - 0.5) * 0.012
  const row = Math.floor(wv * rows), x = wu * across + (mod(row, 2) ? 0.5 : 0)
  const id = [mod(Math.floor(x), across), mod(row, rows)]
  const fx = x - Math.floor(x), fy = wv * rows - row
  const ex = Math.min(fx, 1 - fx) / across * 1000, ey = Math.min(fy, 1 - fy) / rows * 1000
  const chip = (noise(u, v, 44, 44, 12) - 0.4) * 9
  const body = smooth(5, 13, Math.min(ex, ey) - Math.max(chip, 0))
  const kind = hash(...id, 2), out = hash(...id, 4)
  const grain = fbm(u, v, 40, 40, 4, 20), mortar = 0.3 + 0.12 * fbm(u, v, 60, 60, 3, 30)
  let height = mix(mortar, 0.62 + out * 0.12 + (grain - 0.5) * 0.12 - smooth(0.62, 0.74, fbm(u, v, 50, 50, 3, 41)) * 0.08, body)
  const soot = fbm(u, v, 4, 4, 5, 50)
  let color = mix3(BRICKS[Math.floor(kind * BRICKS.length)], hex(0x4c2a24), sat((0.52 - grain) * 2) * 0.8).map((c) => c * (0.72 + 0.5 * out))
  color = mix3(hex(0xa39a88).map((c) => c * (0.6 + 0.6 * grain)), color, body)
  color = color.map((c) => c * mix(0.55, 1.08, smooth(0.3, 0.62, soot)))
  const torn = fbm(u, v, 3, 3, 6, 80) + (noise(u, v, 26, 26, 90) - 0.5) * 0.05
  const coat = smooth(0.565, 0.578, torn)
  const plaster = 0.86 + 0.05 * fbm(u, v, 16, 16, 5, 100) + 0.05 * smooth(0.578, 0.66, torn)
  height = mix(height, plaster, coat)
  const cream = mix3(hex(0xe6d8bd), hex(0xb79c78), sat((0.56 - fbm(u, v, 7, 7, 5, 110)) * 4))
  color = mix3(color, cream, coat).map((c) => c * (1 - 0.5 * smooth(0.545, 0.567, torn) * (1 - coat)))
  return { height, color, rough: mix(mix(0.95, 0.74, body), 0.88, coat), shade: mix(mix(0.5, 1, body), 1, coat) }
})

// Boards with sea-green paint that comes off.
surface('board', 1024, 40, (u, v) => {
  const n = 5, i = Math.floor(u * n), f = u * n - i, far = Math.min(f, 1 - f) / n * 1000
  const lift = hash(i, 0, 5), shift = hash(i, 1, 5)
  const bend = (noise(u, v + shift, 5, 3, 8) - 0.5) * 0.06
  const knot = [0.5 + (hash(i, 2) - 0.5) * 0.5, hash(i, 3)]
  const ky = mod(v - knot[1] + 0.5, 1) - 0.5, kd = Math.hypot((f - knot[0]) * 0.2, ky * 0.55)
  const rings = Math.sin((f * 13 + bend * 90 + 2.4 * Math.exp(-kd * 26) * 6 + shift * 40) * 2.2)
  const fiber = fbm(u + bend * 0.1, v, 160, 5, 3, 12)
  const wood = 0.5 + rings * 0.11 + (fiber - 0.5) * 0.7
  const crack = smooth(0.66, 0.76, fbm(u + bend * 0.2, v, 60, 3, 3, 30))
  const gap = smooth(2, 9, far)
  let color = mix3(hex(0x5e4632), hex(0xb08d63), sat(wood)).map((c) => c * (0.7 + 0.45 * lift) * (1 - 0.6 * crack))
  color = mix3(color, hex(0x2d1d13), smooth(0.055, 0.02, kd) * 0.85)
  const worn = fbm(u, v, 24, 5, 5, 60) * 0.75 + fiber * 0.4 + smooth(26, 2, far) * 0.16 + smooth(0.6, 1, Math.abs(v - 0.5) * 2) * 0.05
  const paint = (1 - smooth(0.605, 0.622, worn)) * gap
  const tone = mix3(hex(0x2f6b66), hex(0x6fa596), sat(fbm(u, v, 6, 6, 4, 70) * 1.5 - 0.3)).map((c) => c * (0.82 + 0.3 * lift))
  color = mix3(color, tone.map((c) => c * (0.9 + 0.2 * fiber)), paint).map((c) => c * mix(0.12, 1, gap))
  // Two iron nails in each board, at the cross bars.
  let height = mix(0.1, 0.55 + lift * 0.08 + (wood - 0.5) * 0.11 - crack * 0.12 + paint * 0.05, gap)
  let rough = mix(0.86, 0.5, paint)
  for (const [nx, ny] of [[0.26, 0.12], [0.74, 0.12], [0.26, 0.88], [0.74, 0.88]]) {
    const d = Math.hypot((f - nx) / n, v - ny) * 1000, head = smooth(8, 5.5, d)
    color = mix3(mix3(color, hex(0x7a3c1c), smooth(26, 6, d + (v < ny ? 9 : 0)) * 0.55), hex(0x3a3532), head)
    height = mix(height, 0.72 - d * 0.008, head); rough = mix(rough, 0.45, head)
  }
  return { height, color, rough, shade: mix(0.2, 1, gap) }
})

// A rug with a sun, birds of eight feathers and a border. A quarter of it is drawn and turned.
const RUG = { ink: hex(0x1d2440), red: hex(0x9c2f2a), gold: hex(0xd9a441), cream: hex(0xeadcc0), sea: hex(0x3d7c80), rose: hex(0xc96f55) }
const rugWide = 768, rugHigh = 1152
save('rug', rugWide, rugHigh, (px, py) => {
  // Knots: the pattern has steps.
  const kx = Math.floor(px / 4), ky = Math.floor(py / 4), W = rugWide / 4, H = rugHigh / 4
  const x = Math.abs(kx + 0.5 - W / 2), y = Math.abs(ky + 0.5 - H / 2)
  const edge = Math.min(W / 2 - x, H / 2 - y)
  let c = RUG.red
  const along = W / 2 - x < H / 2 - y ? y : x
  if (edge < 3) c = RUG.ink
  else if (edge < 6) c = RUG.gold
  else if (edge < 25) { // The border: diamonds and hooks.
    const a = mod(along, 22) - 11, b = edge - 15.5, d = Math.abs(a) + Math.abs(b)
    c = RUG.ink
    if (d < 9.5) c = RUG.cream
    if (d < 7.5) c = RUG.sea
    if (d < 3.6) c = RUG.gold
    if (d > 12 && Math.abs(b) > 5 && Math.abs(b) < 8) c = RUG.rose
  } else if (edge < 28) c = RUG.gold
  else if (edge < 30) c = RUG.ink
  else {
    const r = Math.hypot(x, y * 0.92), a = Math.atan2(y * 0.92, x)
    const step = Math.abs(x) * 1.15 + Math.abs(y) * 0.72 // The large diamond of the center.
    if (step < 74) c = RUG.ink
    if (step < 71 && step > 67) c = RUG.gold
    const petal = 26 + 11 * Math.cos(a * 8), petal2 = 17 + 6 * Math.cos(a * 8 + Math.PI)
    if (step < 67 && mod(Math.floor(x / 3) + Math.floor(y / 3), 6) === 0) c = RUG.sea
    if (r < petal + 3) c = RUG.gold
    if (r < petal) c = RUG.rose
    if (r < petal2 + 2) c = RUG.ink
    if (r < petal2) c = RUG.cream
    if (r < 9) c = RUG.gold
    if (r < 5) c = RUG.red
    if (step >= 74) { // Small trees in the four corners, and dots.
      const tx = x - 48, ty = y - 88, leaf = Math.abs(tx) + Math.abs(mod(ty, 9) - 4.5) * 1.6
      const wide = 15 - Math.abs(ty) * 0.42
      if (Math.abs(ty) < 30 && Math.abs(tx) < wide && leaf < wide) c = Math.abs(tx) < 1.2 ? RUG.ink : mod(Math.floor(ty / 9), 2) ? RUG.gold : RUG.cream
      else if (mod(x, 12) < 2 && mod(y, 12) < 2) c = RUG.gold
    }
  }
  const u = px / rugWide, v = py / rugHigh
  const row = 0.86 + 0.14 * hash(kx, ky, 3) - 0.1 * (mod(py, 4) < 1 ? 1 : 0) - 0.05 * (mod(px, 4) < 1 ? 1 : 0)
  const old = mix(0.72, 1.06, fbm(u, v, 3, 5, 4, 12)) * mix(0.94, 1.04, hash(0, ky, 9))
  return encode(mix3(c, [0.45, 0.4, 0.32], 0.13 + 0.12 * fbm(u, v, 9, 12, 4, 30)).map((q) => q * row * old))
}, 84)

// A moth in eight pictures of its flight.
const FRAME = 160
save('moth', FRAME * 4, FRAME * 2, (px, py) => {
  const frame = Math.floor(px / FRAME) + 4 * Math.floor(py / FRAME)
  const open = 0.56 + 0.44 * Math.cos(frame / 8 * 2 * Math.PI)
  let sum = [0, 0, 0, 0]
  for (let k = 0; k < 9; k++) {
    const x = (mod(px, FRAME) + (k % 3 + 0.5) / 3) / FRAME * 2 - 1, y = 1 - (mod(py, FRAME) + (Math.floor(k / 3) + 0.5) / 3) / FRAME * 2
    const wx = Math.abs(x) / (0.16 + 0.84 * open), lift = (1 - open) * Math.abs(x) * 0.7
    const wy = y - lift + 0.06
    let c = null
    const wing = (cx, cy, rx, ry, turn) => { // The distance in an egg: below 1 is in it.
      const s = Math.sin(turn), o = Math.cos(turn), a = ((wx - cx) * o + (wy - cy) * s) / rx, b = ((wy - cy) * o - (wx - cx) * s) / ry
      return Math.hypot(a, b * (1 + 0.35 * a))
    }
    const hind = wing(0.36, -0.3, 0.34, 0.27, -0.7), fore = wing(0.46, 0.2, 0.5, 0.27, 0.42)
    const veins = 0.86 + 0.14 * Math.sin(Math.atan2(wy + 0.02, wx) * 26)
    const color = (d, inner, outer) => mix3(inner, outer, smooth(0.35, 0.95, d)).map((q) => q * veins)
    if (hind < 1) { c = color(hind, hex(0xe9b872), hex(0xa85f35)); if (hind > 0.86) c = hex(0x4b2a22); if (Math.hypot(wx - 0.42, wy + 0.36) < 0.075) c = hex(0x3a2030) }
    if (fore < 1) {
      c = color(fore, hex(0xf6e2b4), hex(0xc98a4b))
      if (Math.abs(fore - 0.72) < 0.05) c = hex(0x7a4630)
      if (fore > 0.9) c = hex(0x51302a)
      const eye = Math.hypot(wx - 0.56, wy - 0.24)
      if (eye < 0.12) c = hex(0x43283a)
      if (eye < 0.085) c = hex(0x6fb0a8)
      if (eye < 0.04) c = hex(0xfff3d0)
    }
    const body = Math.hypot(x / 0.075, (y + 0.02) / (0.36 - 0.05 * Math.abs(y)))
    if (body < 1) c = mix3(hex(0xdcc09a), hex(0x6a4632), sat(Math.abs(x) / 0.075 + 0.35 * Math.sin(y * 60)))
    if (Math.hypot(x / 0.08, (y - 0.34) / 0.08) < 1) c = hex(0x6d4a36)
    const feeler = Math.abs(Math.abs(x) - 0.05 - (y - 0.38) * 0.55)
    if (y > 0.38 && y < 0.66 && feeler < 0.016) c = hex(0x8a6446)
    if (c) { for (let q = 0; q < 3; q++) sum[q] += c[q]; sum[3]++ }
  }
  const n = Math.max(sum[3], 1)
  return [...encode([sum[0] / n, sum[1] / n, sum[2] / n]), sum[3] / 9 * 255]
}, 88)
