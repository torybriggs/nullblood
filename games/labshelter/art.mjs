#!/usr/bin/env node
// Makes the picture of `labshelter`: node games/labshelter/art.mjs. All of it comes from the code in this file.
// `moth.png` is a flip-book with 4 columns and 2 rows: the wings go from open to closed and back, so the last picture is like the first one.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { png } from '../../tools/lib/png.mjs'

const OUT = fileURLToPath(new URL('assets/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const sat = (x) => Math.min(1, Math.max(0, x))
/** How deep a place is in an oval: 1 in the middle, 0 at the edge. */
const oval = (x, y, cx, cy, wide, high, turn) => {
  const [dx, dy, c, s] = [x - cx, y - cy, Math.cos(turn), Math.sin(turn)]
  return 1 - Math.hypot((dx * c + dy * s) / wide, (dy * c - dx * s) / high)
}

/** The moth from above. `x` and `y` go from -1 to 1, y goes up, and `open` is the width of the wings. */
function moth(x, y, open) {
  const w = Math.abs(x) / open
  const upper = oval(w, y, 0.46, 0.24, 0.5, 0.29, 0.5), lower = oval(w, y, 0.3, -0.3, 0.36, 0.3, -0.7)
  const wing = Math.max(upper, lower), body = oval(x, y, 0, -0.02, 0.085, 0.5, 0)
  const horn = 0.022 - Math.abs(Math.abs(x) - 0.05 - 0.5 * Math.max(y - 0.42, 0) ** 0.8) - (y < 0.42 || y > 0.72 ? 1 : 0)
  const spot = oval(w, y, 0.56, 0.3, 0.11, 0.1, 0), band = Math.abs(wing - 0.24) < 0.07 ? 0.62 : 1, rim = wing < 0.1 ? 0.5 : 1
  const fur = 0.92 + 0.08 * Math.sin(w * 40 + y * 26)
  let c = [0.93, 0.78, 0.54].map((v, k) => v * band * rim * fur * (1 - 0.12 * k * (1 - sat(wing * 2))))
  if (spot > 0 && upper > 0) c = spot > 0.45 ? [0.2, 0.12, 0.1] : [0.96, 0.6, 0.26]
  if (body > 0 || horn > 0) c = [0.46, 0.33, 0.22].map((v) => v * (0.75 + 0.5 * body))
  return [...c, sat(Math.max(wing * 14, body * 7, horn * 40))]
}

const file = png(4 * 96, 2 * 96, (u, v) => {
  const [column, row] = [Math.floor(u * 4), Math.floor(v * 2)]
  const open = 0.22 + 0.74 * Math.abs(Math.cos(Math.PI * (row * 4 + column) / 7))
  return moth((u * 4 - column) * 2 - 1, 1 - (v * 2 - row) * 2, open)
})
writeFileSync(`${OUT}moth.png`, file)
console.log(`moth.png: ${file.length} bytes`)
