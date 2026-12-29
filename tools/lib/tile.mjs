// Parts for pictures from code that repeat with no seam: chance, soft noise, and a loop over the texels around a place.

export const wrap = (v, n) => ((v % n) + n) % n
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const mix = (a, b, t) => a + (b - a) * t

/** The same numbers for the same seed: 0 to 1. */
export function dice(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Gradient noise that repeats after `cells` cells: about -1 to 1. */
export function noise(chance, cells) {
  const turn = Float32Array.from({ length: cells * cells }, () => chance() * Math.PI * 2), gx = turn.map(Math.cos), gy = turn.map(Math.sin)
  return (u, v) => {
    const x = wrap(u, 1) * cells, y = wrap(v, 1) * cells, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
    const at = (i, j) => { const k = ((y0 + j) % cells) * cells + ((x0 + i) % cells); return gx[k] * (fx - i) + gy[k] * (fy - j) }
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    return 1.5 * mix(mix(at(0, 0), at(1, 0), sx), mix(at(0, 1), at(1, 1), sx), sy)
  }
}

/** Octaves of it: each has twice the cells and `keep` of the strength. */
export function octaves(chance, cells, count, keep = 0.5) {
  const all = Array.from({ length: count }, (_, i) => noise(chance, cells << i))
  return (u, v) => all.reduce((sum, f, i) => sum + f(u, v) * keep ** i, 0)
}

/** Calls `f(index, dx, dy)` for each texel of a square of `n` texels with the radius `r` around (x, y). It goes over the edge to the other side. */
export function around(n, x, y, r, f) {
  for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) f(wrap(j, n) * n + wrap(i, n), i + 0.5 - x, j + 0.5 - y)
}
