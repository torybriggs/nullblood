#!/usr/bin/env node
// Makes the ground pictures of Slumberfell from `docs/showcase/maps/`: node games/slumberfell/ground.mjs [name...]. An image model made the sources for this game.
// `mat` has no source: this file draws it. `cliff` is not from here: `assets/LICENSE.md`.
// Each ground has the color in RGB and the height in alpha, repeats with no seam, and has two sizes: `skin.webp` (1024) and `skin-512.webp`.
// The height comes from the light of the picture: a crack is darker than the stone around it. Wide stains go out of both, because they show the repeats.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { png } from '../../tools/lib/png.mjs'

const FROM = fileURLToPath(new URL('../../docs/showcase/maps/', import.meta.url))
const TO = fileURLToPath(new URL('assets/', import.meta.url))
const N = 1024
/** `wide`: the part of the wide stains that goes out. `band`: texels at the seams that mix, across and down. */
const MAPS = { skin: { wide: 0.5, band: [96, 96] }, soil: { wide: 0.8, band: [64, 64] }, shore: { wide: 0.9, band: [96, 96] }, bark: { wide: 0.6, band: [96, 160] } }

const wrap = (v, n) => ((v % n) + n) % n
/** The mean of a square of 2r + 1 texels, for a picture that repeats. */
function blur(a, n, r) {
  const row = new Float32Array(n * n), out = new Float32Array(n * n)
  for (const [from, to, step, line] of [[a, row, 1, n], [row, out, n, 1]]) {
    for (let j = 0; j < n; j++) {
      let sum = 0
      for (let i = -r; i <= r; i++) sum += from[j * line + wrap(i, n) * step]
      for (let i = 0; i < n; i++) { to[j * line + i * step] = sum / (2 * r + 1); sum += from[j * line + wrap(i + r + 1, n) * step] - from[j * line + wrap(i - r, n) * step] }
    }
  }
  return out
}

/** Writes both sizes. `texel(i)` gives red, green, blue and alpha of texel `i`; `weigh` multiplies the color by alpha while it makes the small one. */
function write(name, texel, weigh) {
  for (const [size, suffix, quality] of [[1024, '', '50'], [512, '-512', '55']]) {
    const file = join(tmpdir(), `slumberfell-${name}-${process.pid}.png`)
    const step = N / size
    writeFileSync(file, png(size, size, (u, v) => {
      const sum = [0, 0, 0, 0]
      let all = 0
      for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
        const c = texel((Math.floor(v * size) * step + b) * N + Math.floor(u * size) * step + a)
        const w = weigh ? c[3] + 1e-3 : 1
        for (let k = 0; k < 3; k++) sum[k] += c[k] * w
        sum[3] += c[3]
        all += w
      }
      return [...sum.slice(0, 3).map((c) => c / all), sum[3] / step / step]
    }))
    execFileSync('cwebp', ['-quiet', '-exact', '-q', quality, '-alpha_q', weigh ? '60' : '12', '-m', '6', file, '-o', `${TO}${name}${suffix}.webp`])
    rmSync(file)
  }
}
const read = (file, w, h, format, filter) => execFileSync('ffmpeg', ['-v', 'error', '-i', FROM + file, '-vf', filter ?? `scale=${w}:${h}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', format, '-'], { maxBuffer: 1 << 28 })

const wanted = process.argv.slice(2), makes = (name) => !wanted.length || wanted.includes(name)

mkdirSync(TO, { recursive: true })
for (const [name, { wide, band: [bx, by] }] of Object.entries(MAPS)) {
  if (!makes(name)) continue
  // The source is larger by the bands. Its end goes over its start, so the seam is inside of a soft mix.
  const [w, h] = [N + bx, N + by]
  const raw = read(`${name}.jpg`, w, h, 'rgb24')
  const at = (x, y, k) => raw[(y * w + x) * 3 + k] / 255
  const soft = (t) => t * t * (3 - 2 * t)
  const color = [0, 1, 2].map(() => new Float32Array(N * N))
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 3; k++) {
    const line = (v) => x < bx ? at(x + N, v, k) + (at(x, v, k) - at(x + N, v, k)) * soft(x / bx) : at(x, v, k)
    color[k][y * N + x] = y < by ? line(y + N) + (line(y) - line(y + N)) * soft(y / by) : line(y)
  }
  const light = color[0].map((r, i) => 0.3 * r + 0.6 * color[1][i] + 0.1 * color[2][i])
  const around = blur(blur(light, N, 60), N, 60)
  const mean = light.reduce((a, b) => a + b) / light.length
  const small = light.map((v, i) => v - around[i])
  const spread = Math.sqrt(small.reduce((a, b) => a + b * b, 0) / small.length)
  write(name, (i) => {
    const even = 1 + (mean / around[i] - 1) * wide
    return [color[0][i] * even, color[1][i] * even, color[2][i] * even, Math.min(1, Math.max(0.08, 0.55 + small[i] / spread * 0.17))]
  })
}

// Plants on a clear ground. The color of a leaf goes far out over its edge, because a smaller level mixes both.
for (const name of ['ivy', 'fern', 'reeds', 'leaves']) {
  if (!makes(name)) continue
  const raw = read(`${name}.png`, N, N, 'rgba')
  const alpha = Float32Array.from({ length: N * N }, (_, i) => { const t = Math.min(1, Math.max(0, (raw[i * 4 + 3] / 255 - 0.3) / 0.4)); return t * t * (3 - 2 * t) })
  const wideOnes = [4, 16, 64, 200].map((r) => [blur(alpha, N, r), ...[0, 1, 2].map((k) => blur(alpha.map((a, i) => a * raw[i * 4 + k] / 255), N, r))])
  write(name, (i) => {
    const near = wideOnes.find((w) => w[0][i] > 0.004) ?? wideOnes[3]
    const own = alpha[i]
    return [0, 1, 2].map((k) => raw[i * 4 + k] / 255 * own + near[k + 1][i] / Math.max(near[0][i], 1e-4) * (1 - own)).concat(own)
  }, true)
}

// Old grass that lies flat: 6400 blades, one over the other, and each one has a shade below it. A high blade is lighter. It is drawn at twice the size.
if (makes('mat')) {
  const S = N * 2, color = new Float32Array(S * S * 3), high = new Float32Array(S * S).fill(0.08), last = new Int32Array(S * S).fill(-1)
  for (let i = 0; i < S * S; i++) color.set([0.20, 0.145, 0.085], i * 3)
  let seed = 7
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  // The way that the grass lies turns slowly.
  const turn = Math.PI * 2 / S, way = (x, y) => 0.55 * Math.sin(x * turn + 1.3 * Math.sin(y * turn)) + 0.40 * Math.sin(2 * y * turn + 2.1) + 0.22 * Math.sin(3 * x * turn - 2 * y * turn)
  const BLADES = 6400
  for (let i = 0; i < BLADES; i++) {
    const up = i / BLADES, x = random() * S, y = random() * S, long = 140 + 280 * random(), half = 5 + 6 * random()
    const start = way(x, y) + (random() - 0.5) * (random() < 0.15 ? 2.6 : 0.8), bend = (random() - 0.5) * 0.9
    const dry = random(), light = (0.42 + 0.58 * up) * (0.82 + 0.36 * random()), tone = [0.59 + 0.24 * dry, 0.485 + 0.155 * dry, 0.24 + 0.17 * dry].map((c) => c * light)
    // Calls `dot(texel, across)` for each texel of the blade, moved by `off`. `across` is -1 to 1 from side to side.
    const stamp = (off, grow, mark, dot) => {
      for (let d = 0, px = x, py = y; d < long; d += 0.6) {
        const t = d / long, a = start + bend * t, w = half * grow * Math.min(1, 1.25 * (1 - t) + 0.02) * Math.min(1, 0.5 + t * 2)
        px += Math.cos(a) * 0.6; py += Math.sin(a) * 0.6
        for (let e = -w; e <= w; e += 0.6) {
          const k = wrap(Math.round(py + Math.cos(a) * e + off), S) * S + wrap(Math.round(px - Math.sin(a) * e + off), S)
          if (last[k] !== mark) { last[k] = mark; dot(k, e / w) }
        }
      }
    }
    stamp(5, 1.15, i * 2, (k) => { for (let c = 0; c < 3; c++) color[k * 3 + c] *= 0.60 })
    stamp(0, 1, i * 2 + 1, (k, across) => { high[k] = 0.16 + 0.80 * up; for (let c = 0; c < 3; c++) color[k * 3 + c] = Math.min(1, tone[c] * (1.22 - 0.30 * Math.abs(across + 0.25))) })
  }
  write('mat', (i) => {
    const k = Math.floor(i / N) * 2 * S + (i % N) * 2, four = [k, k + 1, k + S, k + S + 1]
    return [0, 1, 2].map((c) => four.reduce((sum, j) => sum + color[j * 3 + c], 0) / 4).concat(four.reduce((sum, j) => sum + high[j], 0) / 4)
  })
}
