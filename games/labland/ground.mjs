#!/usr/bin/env node
// Makes the pictures of the land: node games/labland/ground.mjs. It needs some seconds, and no source but the rock of Slumberfell.
// `grass`, `earth`, `rock` and `sand`: 1024 square, 2.5 m wide, with no seam. The color is in RGB, and the height is in alpha.
// `map` is the painted map, 256 square for 240 m. Red is earth, green is rock, blue is sand, white is grass, and black lets the height and the
// slope decide. A person can paint it in any program.
import { execFile, execFileSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { png } from '../../tools/lib/png.mjs'
import { around, clamp, dice, mix, octaves, step } from '../../tools/lib/tile.mjs'

const TO = fileURLToPath(new URL('assets/', import.meta.url))
const N = 1024, MM = 2500 / N
const each = (f) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(y * N + x, (x + 0.5) / N, (y + 0.5) / N) }
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t))

/** The mean of a square with the radius `r`, for a picture that repeats. */
function blur(a, r) {
  const row = new Float32Array(N * N), out = new Float32Array(N * N)
  for (const [from, to, s, line] of [[a, row, 1, N], [row, out, N, 1]]) for (let j = 0; j < N; j++) {
    let sum = 0
    for (let k = -r; k <= r; k++) sum += from[j * line + ((k + N) % N) * s]
    for (let k = 0; k < N; k++) { to[j * line + k * s] = sum / (2 * r + 1); sum += from[j * line + ((k + r + 1) % N) * s] - from[j * line + ((k - r + N) % N) * s] }
  }
  return out
}
/** Takes the wide light and dark places out of a color: from far they show the repeat, and `Layers` makes its own. */
function even(color) {
  for (let k = 0; k < 3; k++) {
    const one = Float32Array.from({ length: N * N }, (_, i) => color[i * 3 + k]), wide = blur(blur(one, 50), 50), mean = one.reduce((a, b) => a + b) / one.length
    for (let i = 0; i < one.length; i++) color[i * 3 + k] = clamp(one[i] * mix(1, mean / wide[i], 0.85))
  }
}

/** Blades that lie over each other. The highest one shows. No large stains: they show the repeat from far, and `Layers` makes them. */
function grass() {
  const chance = dice(5), between = (a, b) => a + (b - a) * chance()
  const high = new Float32Array(N * N), color = new Float32Array(N * N * 3), wide = octaves(chance, 5, 3), fine = octaves(chance, 60, 2)
  each((i, u, v) => { high[i] = 0.10 + 0.05 * fine(u, v); color.set(blend([0.20, 0.17, 0.09], [0.16, 0.19, 0.08], step(-0.4, 0.4, wide(u, v))), i * 3) })
  for (let n = 0; n < 34000; n++) {
    const x = between(0, N), y = between(0, N), rich = step(-0.55, 0.35, wide(x / N, y / N))
    if (chance() > 0.75 + 0.25 * rich) continue
    const long = between(22, 62) * (0.8 + 0.2 * rich), wide_ = between(1.0, 2.0), way = between(0, Math.PI * 2), bow = between(-0.03, 0.03), top = between(0.45, 1) * (0.8 + 0.2 * rich)
    const dry = chance() < 0.13 ? 1 : 0, light = between(0.8, 1.2)
    const root = [0.16, 0.22, 0.07], tip = dry ? [0.62, 0.54, 0.28] : blend([0.36, 0.43, 0.17], [0.51, 0.53, 0.24], chance())
    for (let s = 0, a = x, b = y; s < long; s += 0.7) {
      const t = s / long, go = way + bow * s, r = wide_ * (1 - t * 0.85)
      a += Math.cos(go) * 0.7; b += Math.sin(go) * 0.7
      const h = 0.15 + (top - 0.15) * Math.sin(Math.min(t * 1.25, 1) * Math.PI * 0.5)
      around(N, a, b, r, (i, dx, dy) => {
        const off = (-dx * Math.sin(go) + dy * Math.cos(go)) / r, now = h * (1 - 0.12 * off * off)
        if (Math.abs(off) > 1 || now <= high[i]) return
        high[i] = now
        color.set(blend(root, tip, Math.min(t * 1.6, 1)).map((c) => c * light * (0.9 + 0.12 * off)), i * 3)
      })
    }
  }
  return { high, color }
}

/** Dry earth: lumps, grit and round stones that are half in it. */
function earth() {
  const chance = dice(9), between = (a, b) => a + (b - a) * chance()
  const high = new Float32Array(N * N), color = new Float32Array(N * N * 3), lumps = octaves(chance, 9, 6, 0.62), stain = octaves(chance, 4, 4), grit = octaves(chance, 220, 1)
  each((i, u, v) => {
    const h = lumps(u, v)
    high[i] = 0.36 + 0.20 * h + 0.05 * grit(u, v)
    color.set(blend(blend([0.37, 0.27, 0.18], [0.50, 0.39, 0.27], step(-1.1, 1.1, h)), [0.42, 0.34, 0.24], 0.3 * step(-0.2, 0.5, stain(u, v))).map((c) => c * (1 + 0.10 * grit(u, v))), i * 3)
  })
  for (let n = 0; n < 2600; n++) {
    const x = between(0, N), y = between(0, N), r = 1.6 + 10 * chance() ** 5, turn = between(0, Math.PI), flat = between(0.6, 1), [c, s] = [Math.cos(turn), Math.sin(turn)]
    const tone = blend([0.46, 0.38, 0.29], [0.62, 0.57, 0.49], chance()), up = 0.28 + between(0.05, 0.12) + r * 0.022
    around(N, x, y, r + 1, (i, dx, dy) => {
      const far = Math.hypot(dx * c + dy * s, (dy * c - dx * s) / flat) / r
      const h = up + 0.05 * r * Math.sqrt(Math.max(1 - far * far, 0))
      if (far < 1 && h > high[i]) { high[i] = Math.min(h, 1); color.set(tone.map((t) => t * (0.94 + 0.08 * grit((x + dx) / N, (y + dy) / N))), i * 3) }
    })
  }
  return { high, color }
}

/** Sand with ripples of the wind: long low waves that join and end. */
function sand() {
  const chance = dice(13), warp = octaves(chance, 3, 3), grain = octaves(chance, 256, 1), soft = octaves(chance, 6, 3), rest = octaves(chance, 4, 2)
  const high = new Float32Array(N * N), color = new Float32Array(N * N * 3)
  each((i, u, v) => {
    const turn = (v * 17 + u * 3 + 1.1 * warp(u, v)) % 1, t = turn < 0 ? turn + 1 : turn
    // A slow rise and a short fall.
    const wave = t < 0.7 ? step(0, 0.7, t) : step(1, 0.7, t), much = 0.25 + 0.75 * step(-0.45, 0.35, rest(u, v))
    high[i] = clamp(0.35 + 0.34 * wave * much + 0.12 * soft(u, v) + 0.05 * grain(u, v))
    color.set(blend([0.66, 0.55, 0.39], [0.80, 0.70, 0.52], clamp(0.35 + 0.4 * wave * much + 0.35 * soft(u, v))).map((c) => c * (1 + 0.09 * grain(u, v))), i * 3)
  })
  return { high, color }
}

/** The cliff of Slumberfell. A crack is darker than the stone around it, so its height comes from its light, less the wide stains. */
function rock() {
  const from = fileURLToPath(new URL('../slumberfell/assets/cliff.webp', import.meta.url))
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', from, '-vf', `scale=${N}:${N}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 })
  const light = new Float32Array(N * N)
  each((i) => { light[i] = (raw[i * 3] * 0.3 + raw[i * 3 + 1] * 0.6 + raw[i * 3 + 2] * 0.1) / 255 })
  const wide = blur(light, 60)
  const high = light.map((l, i) => clamp(0.55 + (l - wide[i]) * 2.6)), color = new Float32Array(N * N * 3)
  each((i) => { for (let k = 0; k < 3; k++) color[i * 3 + k] = clamp((raw[i * 3 + k] / 255) * mix(1, 0.32 / wide[i], 0.7) * [1.36, 1.27, 1.14][k]) })
  return { high, color }
}

/** A way of earth through the valley, two bare rocks, a place of sand at the lake, and grass that keeps the ledge free. x and z in meters. */
function map() {
  const chance = dice(3), rough = octaves(chance, 24, 3)
  return (u, v) => {
    const x = (u - 0.5) * 240, z = (v - 0.5) * 240, r = rough(u, v)
    const way = 3 + 11 * Math.sin(z * 0.034 + 0.6) + 4 * Math.sin(z * 0.081)
    const spot = (a, b, size) => step(size * 1.15, size * 0.35, Math.hypot(x - a, z - b) + r * size * 0.45)
    const path = step(3.6, 0.7, Math.abs(x - way) + r * 1.1), camp = spot(8, 22, 8)
    return [clamp(Math.max(path, camp * 0.9)), Math.max(spot(-9, -16, 7), spot(30, 44, 9)), spot(18, -12, 9) * (1 - path)]
  }
}

const run = promisify(execFile)
async function write(name, size, texel, flags) {
  const file = join(tmpdir(), `labland-${name}-${process.pid}.png`)
  writeFileSync(file, png(size, size, texel))
  await run('cwebp', ['-quiet', '-exact', '-m', '4', ...flags, file, '-o', `${TO}${name}.webp`])
  rmSync(file)
}
await Promise.all(Object.entries({ grass, earth, rock, sand }).map(([name, make]) => {
  const { high, color } = make()
  even(color)
  return write(name, N, (u, v) => { const i = Math.floor(v * N) * N + Math.floor(u * N); return [color[i * 3], color[i * 3 + 1], color[i * 3 + 2], high[i]].map((c) => clamp(c)) }, ['-q', '55', '-alpha_q', '30'])
}))
await write('map', 256, (() => { const f = map(); return (u, v) => [...f(u, v), 1] })(), ['-lossless'])
