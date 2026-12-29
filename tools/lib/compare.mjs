// Our sound beside a recording of the real thing: the same start, the same level, one picture, and the numbers that show what is missing.
import { RATE, readSound, writeSpectrogram } from './sound.mjs'

const BANDS = [['low', 0, 250], ['mid', 250, 2000], ['high', 2000, 24000]]
const db = (x) => 20 * Math.log10(Math.max(x, 1e-6))

/** `seconds` of a sound file from second `from`, in mono at the rate of the synth. */
export function clip(file, from = 0, seconds = 3) {
  const { rate, sides } = readSound(file), last = sides.length - 1
  return Float32Array.from({ length: Math.min(seconds, sides[0].length / rate - from) * RATE }, (_, i) => {
    const at = (from + i / RATE) * rate, n = Math.floor(at), f = at - n
    const mono = (k) => ((sides[0][k] ?? 0) + (sides[last][k] ?? 0)) / 2
    return mono(n) * (1 - f) + mono(n + 1) * f
  })
}

/** The part of a sound between two frequencies: two filters of 12 dB in each direction. */
function band(x, low, high) {
  const pass = (xs, f, type) => {
    const w = 2 * Math.PI * f / RATE, a = Math.sin(w) / Math.SQRT2, c = Math.cos(w), k = 1 + a
    const b = type === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -1 - c, (1 + c) / 2]
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    return xs.map((v) => { const y = (b[0] * v + b[1] * x1 + b[2] * x2 + 2 * c * y1 - (1 - a) * y2) / k; x2 = x1; x1 = v; y2 = y1; y1 = y; return y })
  }
  const up = low ? pass(pass(x, low, 'high'), low, 'high') : x
  return high < RATE / 2 ? pass(pass(up, high, 'low'), high, 'low') : up
}

/** The level of each 2 ms. */
function level(x) {
  const step = RATE / 500
  return Float32Array.from({ length: Math.floor(x.length / step) }, (_, i) => Math.sqrt(x.subarray(i * step, (i + 1) * step).reduce((s, v) => s + v * v, 0) / step))
}

function facts(x) {
  const all = level(x), top = Math.max(...all), at = all.indexOf(top), start = all.findIndex((v) => v > top * 0.1)
  const fall = (e, by) => { const t = Math.max(...e), i = e.indexOf(t), n = e.subarray(i).findIndex((_, k) => e.subarray(i + k, i + k + 5).every((v) => v < t * by)); return n < 0 ? (e.length - i) * 2 : n * 2 }
  const energy = (v) => v.reduce((s, y) => s + y * y, 0), total = energy(x), out = { 'attack ms': (at - start) * 2, 'fall 20 dB ms': fall(all, 0.1), 'fall 40 dB ms': fall(all, 0.01) }
  for (const [name, lo, hi] of BANDS) {
    const part = band(x, lo, hi)
    out[`${name} %`] = Math.round(100 * energy(part) / total)
    out[`${name} fall ms`] = fall(level(part), 0.1)
  }
  out['peak over mean dB'] = +(db(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)) - db(Math.sqrt(total / x.length))).toFixed(1)
  return out
}

/** Writes the picture: ours is left, the reference is right. Gives the numbers of both. */
export async function compare(ours, ref, file) {
  const ready = [ours, ref].map((x) => {
    const e = level(x), top = Math.max(1e-6, ...e), from = Math.max(0, e.findIndex((v) => v > top * 0.05) - 10) * RATE / 500
    return x.slice(from).map((v) => v * 0.3 / top)
  })
  const long = Math.min(Math.max(...ready.map((x) => x.length)), 3 * RATE), gap = Math.round(long * 0.03)
  const line = new Float32Array(long * 2 + gap)
  ready.forEach((x, i) => line.set(x.subarray(0, long), i * (long + gap)))
  await writeSpectrogram(file, { left: line, right: line }, 1200, { size: 1024, levels: BANDS.map(([, lo, hi]) => band(line, lo, hi)) })
  return { ours: facts(ready[0].subarray(0, long)), reference: facts(ready[1].subarray(0, long)) }
}
