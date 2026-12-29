#!/usr/bin/env node
// Makes `block`, the face of an old cut stone, from code alone: node games/slumberfell/block.mjs [SIZE]. No source picture, and no light in the color.
// It makes the height first, in millimeters, and then the color from it. All parts repeat, so there is no seam. One tile is 2.5 m.
// `block.webp` (1024) and `block-512.webp` have the color in RGB and the height in alpha: 1 is `TOP` mm above the face,
// 0 is `DEEP` mm below it. The grain of the old bone goes along U, and the lines of the chisel cross it.
import { execFile } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { png } from '../../tools/lib/png.mjs'

const TO = fileURLToPath(new URL('assets/', import.meta.url))
const N = 2048, WIDE = 2500, MM = WIDE / N
const TOP = 4, DEEP = 10
/** The mean color in linear light, and the standard deviation of its light. */
const MEAN = [0.60, 0.54, 0.46], SPREAD = 0.06

let seed = 71
const chance = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const between = (a, b) => a + (b - a) * chance()
const wrap = (v, n) => ((v % n) + n) % n
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Gradient noise that repeats after `across` and `down` cells: about -1 to 1. */
function noise(across, down = across) {
  const turn = Float32Array.from({ length: across * down }, () => chance() * Math.PI * 2)
  const gx = turn.map(Math.cos), gy = turn.map(Math.sin)
  return (u, v) => {
    const x = wrap(u, 1) * across, y = wrap(v, 1) * down, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
    const at = (i, j) => { const k = ((y0 + j) % down) * across + ((x0 + i) % across); return gx[k] * (fx - i) + gy[k] * (fy - j) }
    const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    const a = at(0, 0), b = at(0, 1)
    return 1.5 * (a + (at(1, 0) - a) * sx + (b + (at(1, 1) - b) * sx - a - (at(1, 0) - a) * sx) * sy)
  }
}
/** Some octaves of it. Each is two times finer and has `keep` of the strength. Whole numbers turn each octave, so it still repeats, but its cells do
 * not follow the edges of the picture. */
const TURNS = [[2, 1], [1, -2], [3, 2], [2, -3]]
function layers(cells, count, keep = 0.5) {
  const all = Array.from({ length: count }, (_, i) => { const [a, b] = TURNS[i % 4]; return [a, b, noise(Math.max(1, Math.round((cells << i) / Math.hypot(a, b))))] })
  return (u, v) => { let sum = 0, k = 1; for (const [a, b, f] of all) { sum += f(u * a + v * b, v * a - u * b) * k; k *= keep } return sum }
}
const field = (f) => { const out = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] = f((x + 0.5) / N, (y + 0.5) / N); return out }
/** Calls `f(index, dx, dy)` for each texel in a square around a place in millimeters. The square goes over the edge to the other side. */
function around(x, y, r, f) {
  const cx = x / MM, cy = y / MM, n = Math.ceil(r / MM)
  for (let j = Math.floor(cy) - n; j <= cy + n; j++) for (let i = Math.floor(cx) - n; i <= cx + n; i++) f(wrap(j, N) * N + wrap(i, N), (i + 0.5 - cx) * MM, (j + 0.5 - cy) * MM)
}

const cut = new Float32Array(N * N), pits = new Float32Array(N * N), flakes = new Float32Array(N * N), cracks = new Float32Array(N * N), pores = new Float32Array(N * N)
const deeper = (a, i, v) => { if (v > a[i]) a[i] = v }

// The chisel: short, straight, shallow lines in rows, all in one direction. Weather took more than a half of them.
const worn = layers(4, 3)
const WAY = 1.02
const [wx, wy] = [Math.cos(WAY), Math.sin(WAY)]
for (let n = 0; n < 5200; n++) {
  const x = between(0, WIDE), y = between(0, WIDE), left = step(-0.12, 0.45, worn(x / WIDE, y / WIDE))
  if (left < 0.05) continue
  const long = between(45, 130), wide = between(3, 5.5), deep = between(0.4, 1.1) * left, turn = between(-0.05, 0.05), bow = between(-0.0006, 0.0006)
  around(x, y, long / 2 + 6, (i, dx, dy) => {
    const s = dx * wx + dy * wy, t = -dx * wy + dy * wx - s * turn - s * s * bow
    if (Math.abs(t) > wide || Math.abs(s) > long / 2) return
    deeper(cut, i, deep * (1 - step(0, wide, Math.abs(t))) * step(long / 2, long / 5, Math.abs(s)))
  })
}

// Pits: many small ones and few large ones. They come in groups, and none is round.
const groups = layers(6, 3), rough = layers(150, 2, 0.6)
for (let n = 0, made = 0; made < 3000 && n < 40000; n++) {
  const x = between(0, WIDE), y = between(0, WIDE)
  if (chance() > 0.04 + step(0.0, 0.7, groups(x / WIDE, y / WIDE))) continue
  made++
  const r = 1.8 + 12 * chance() ** 6, deep = Math.min(4.2, r * between(0.28, 0.5)), flat = between(0.6, 1), turn = between(0, Math.PI), [c, s] = [Math.cos(turn), Math.sin(turn)]
  around(x, y, r * 1.8, (i, dx, dy) => {
    const far = Math.hypot(dx * c + dy * s, (dy * c - dx * s) / flat) / r + 0.55 * rough((x + dx) / WIDE, (y + dy) / WIDE)
    if (far < 1.15) deeper(pits, i, deep * step(1.15, 0.25, far))
  })
}

// Chips: the face is not flat. In some parts small pieces broke away, each with one low, hard side.
const chips = new Float32Array(N * N), loose = layers(4, 3), edge = layers(60, 3, 0.6)
for (let n = 0, made = 0; made < 3000 && n < 40000; n++) {
  const x = between(0, WIDE), y = between(0, WIDE)
  if (chance() > 0.09 + step(0.0, 0.55, loose(x / WIDE, y / WIDE))) continue
  made++
  const r = 9 + 40 * chance() ** 2.5, turn = between(0, Math.PI * 2), [c, s] = [Math.cos(turn), Math.sin(turn)], flat = between(0.45, 0.9), deep = between(0.4, 0.9) + r * 0.022
  around(x, y, r * 1.6, (i, dx, dy) => {
    const a = (dx * c + dy * s) / r, far = Math.hypot(a, (dy * c - dx * s) / r / flat) + 0.45 * edge((x + dx) / WIDE, (y + dy) / WIDE)
    if (far < 1) deeper(chips, i, deep * step(-1, 0.8, a) * step(0, Math.max(0.08, 3.5 / r), 1 - far))
  })
}

// Flakes: a thin piece broke away. It is shallow: a deep one gets dust, and from some meters away it is a dark square. One side is a low step with a ragged edge, and from there the ground comes back to the face.
const ragged = layers(14, 5, 0.6)
const PLACES = [[0.16, 0.21, 250], [0.86, 0.36, 130], [0.37, 0.50, 60], [0.63, 0.68, 190], [0.30, 0.86, 90], [0.90, 0.85, 45]]
for (const [u, v, r] of PLACES) {
  const x = u * WIDE, y = v * WIDE, turn = between(0, Math.PI * 2), [c, s] = [Math.cos(turn), Math.sin(turn)], flat = between(0.35, 0.8), deep = between(1.0, 1.9)
  around(x, y, r * 1.7, (i, dx, dy) => {
    const a = (dx * c + dy * s) / r, b = (dy * c - dx * s) / r / flat
    const far = Math.hypot(a, b) + 0.75 * ragged((x + dx) / WIDE, (y + dy) / WIDE)
    if (far > 1) return
    // The step is 9 mm wide. The floor rises to the face at the other side, with a low wave as in a shell.
    const floor = step(-1.05, 0.75, a) * (1 + 0.10 * Math.sin(far * 16))
    deeper(flakes, i, deep * floor * step(0, Math.max(0.05, 14 / r), 1 - far))
  })
}

// Hair cracks: short, straight parts with hard turns, along one way. A crack becomes thin and stops.
function crack(x, y, way, long, wide) {
  for (let gone = 0, off = 0, left = 0; gone < long; gone += 1.2, left -= 1.2) {
    if (left < 0) { off = between(-0.75, 0.75); left = between(6, 45) }
    const go = way + off + 0.5 * edge(x / WIDE, y / WIDE)
    x += Math.cos(go) * 1.2; y += Math.sin(go) * 1.2
    const thick = wide * Math.min(1, 1.6 * (1 - gone / long), 0.3 + gone / 40)
    around(x, y, thick + 1.5, (i, dx, dy) => deeper(cracks, i, step(thick, thick * 0.2, Math.hypot(dx, dy)) * Math.min(1, thick / 1.6)))
    if (wide > 1.7 && chance() < 0.003) crack(x, y, way + (chance() < 0.5 ? -1 : 1) * between(0.5, 1.0), between(90, 260), 1.5)
  }
}
crack(0.05 * WIDE, 0.40 * WIDE, 0.35, 900, 2.2)
crack(0.70 * WIDE, 0.20 * WIDE, 1.9, 760, 2.0)
crack(0.45 * WIDE, 0.72 * WIDE, -0.5, 620, 1.9)

// Old bone: long, thin pores along U.
for (let n = 0; n < 5200; n++) {
  const x = between(0, WIDE), y = between(0, WIDE), long = between(6, 20), wide = between(1.3, 2.1), deep = between(0.3, 1)
  around(x, y, long, (i, dx, dy) => { const far = Math.hypot(dx / long, dy / wide); if (far < 1) deeper(pores, i, deep * step(1, 0.2, far)) })
}

const swell = field(layers(4, 3, 0.55)), lumps = field(layers(55, 3, 0.75)), sand = field(layers(180, 3, 0.75)), stain = field(layers(7, 6, 0.7)), warm = field(layers(5, 3, 0.6)), crumbs = field(layers(420, 1))
const threads = [noise(9, 130), noise(17, 260), noise(33, 520)], fibre = field((u, v) => threads[0](u, v) + 0.8 * threads[1](u, v) + 0.6 * threads[2](u, v))
const height = new Float32Array(N * N)
for (let i = 0; i < height.length; i++) {
  const broken = step(0.2, 1.6, flakes[i])
  height[i] = 1.1 * swell[i] + 0.38 * lumps[i] - chips[i] * (1 - 0.6 * broken) - cut[i] * (1 - broken) * (1 - step(0.1, 0.7, chips[i])) + 0.07 * fibre[i] * (1 - 0.6 * broken) + (0.13 + 0.32 * Math.max(broken, step(0.1, 0.9, chips[i]))) * sand[i] - Math.max(pits[i], flakes[i] + 0.4 * pits[i]) - 1.8 * cracks[i] - 0.55 * pores[i]
}

// The color: dust in the low places, a clean break is a little lighter and more yellow, and the stone has wide, weak changes.
const light = new Float32Array(N * N), tint = new Float32Array(N * N)
for (let i = 0; i < light.length; i++) {
  const broken = step(0.2, 1.6, flakes[i])
  light[i] = 0.015 * stain[i] + 0.030 * lumps[i] + 0.018 * sand[i] + 0.010 * crumbs[i] + 0.009 * fibre[i] + 0.010 * broken + 0.010 * step(0.1, 0.9, chips[i]) - 0.034 * chips[i] - 0.018 * cut[i] - 0.028 * Math.min(pits[i], 3) - 0.17 * cracks[i] - 0.050 * pores[i]
  tint[i] = 0.024 * warm[i] + 0.020 * broken + 0.012 * Math.min(pits[i], 3)
}
const mean = light.reduce((a, b) => a + b, 0) / light.length
const spread = Math.sqrt(light.reduce((a, b) => a + (b - mean) ** 2, 0) / light.length)
// No white spot and no black spot: the light goes softly to a limit.
const soft = (v) => v > 0 ? 2.2 * Math.tanh(v / 2.2) : 4.2 * Math.tanh(v / 4.2)
const color = MEAN.map(() => new Float32Array(N * N))
for (let i = 0; i < light.length; i++) {
  const l = soft((light[i] - mean) / spread) * SPREAD
  MEAN.forEach((m, k) => { color[k][i] = m * (1 + l / 0.55) * (1 + tint[i] * [0.5, 0, -1.3][k]) })
}
MEAN.forEach((m, k) => { const off = m / (color[k].reduce((a, b) => a + b, 0) / (N * N)); for (let i = 0; i < N * N; i++) color[k][i] *= off })
const alpha = height.map((h) => clamp((h + DEEP) / (TOP + DEEP)))

const screen = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
/** `levels`: the number of steps of the height. More steps make a larger file, so a phone gets fewer. */
const SIZES = [[1024, '', '80', 255], [512, '-512', '50', 16]].filter(([size]) => !process.argv[2] || size === +process.argv[2])
await Promise.all(SIZES.map(async ([size, suffix, quality, levels]) => {
  const file = join(tmpdir(), `slumberfell-block-${size}-${process.pid}.png`), n = N / size
  const mix = (a, x, y) => { let sum = 0; for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) sum += a[(y * n + b) * N + x * n + c]; return sum / n / n }
  writeFileSync(file, png(size, size, (u, v) => {
    const x = Math.floor(u * size), y = Math.floor(v * size)
    return [...color.map((c) => screen(mix(c, x, y))), (Math.round(mix(alpha, x, y) * levels) + 0.02) / levels]
  }))
  // The slowest options (`-m 6 -alpha_filter best`) need 90 s, and the files are not much smaller.
  await promisify(execFile)('cwebp', ['-quiet', '-exact', '-q', quality, '-alpha_q', '100', '-sharp_yuv', '-m', size > 512 ? '4' : '6', file, '-o', `${TO}block${suffix}.webp`])
  rmSync(file)
}))
