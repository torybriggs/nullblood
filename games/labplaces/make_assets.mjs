#!/usr/bin/env node
// Makes the pictures and the sounds of this lab: node games/labplaces/make_assets.mjs. It needs `cwebp` and `ffmpeg`. All of it is our own work.
// A picture has noise of many sizes, so the browser needs as long for it as for a painting. A sound is one minute of mono.
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const SIDE = 1024, KINDS = [[[196, 142, 98], [92, 58, 52]], [[120, 158, 122], [44, 70, 78]], [[150, 138, 190], [58, 48, 96]]]
const folder = join(import.meta.dirname, 'assets')
const random = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32 }
const ease = (t) => t * t * (3 - 2 * t)
/** Noise with `cells` cells on a side. The left edge fits the right edge. */
function noise(x, y, cells, seed) {
  const [u, v] = [x / SIDE * cells, y / SIDE * cells], [i, j] = [Math.floor(u), Math.floor(v)], [a, b] = [ease(u - i), ease(v - j)]
  const at = (p, q) => random(p % cells, q % cells, seed)
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
}

KINDS.forEach(([light, dark], kind) => {
  const pixels = Buffer.alloc(SIDE * SIDE * 3)
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    let sum = 0
    for (let o = 0; o < 8; o++) sum += noise(x, y, 4 << o, kind * 10 + o) * 0.75 ** o
    const t = Math.min(1, Math.max(0, (sum / 3.6 - 0.25) * 2))
    for (let c = 0; c < 3; c++) pixels[(y * SIDE + x) * 3 + c] = dark[c] + (light[c] - dark[c]) * t
  }
  execFileSync('cwebp', ['-quiet', '-q', '96', '-o', join(folder, `place-${kind}.webp`), '--', '-'], { input: Buffer.concat([Buffer.from(`P6\n${SIDE} ${SIDE}\n255\n`), pixels]) })
  const low = 110 * 1.25 ** kind // A chord that moves slowly, with some wind.
  const tone = [1, 1.5, 2.01].map((n, i) => `${0.12 / (i + 1)}*sin(2*PI*${low * n}*t)*(0.6+0.4*sin(2*PI*t/${7 + i * 3}))`).join('+')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc=${tone}+0.02*(random(0)-0.5):s=48000:d=60`, '-ac', '1', '-c:a', 'aac', '-b:a', '32k', join(folder, `place-${kind}.m4a`)])
})
