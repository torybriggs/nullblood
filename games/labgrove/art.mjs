#!/usr/bin/env node
// Makes the models of `labgrove`: node games/labgrove/art.mjs. All of it comes from the code in this file.
// `fern.glb` has fronds with holes (alpha), two sides, and vertex colors that make the roots dark. `mushroom.glb` has vertex colors only.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { png } from '../../tools/lib/png.mjs'

const OUT = fileURLToPath(new URL('assets/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const sat = (x) => Math.min(1, Math.max(0, x))
const rand = ((s) => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 1013904223 | 0, (s >>> 0) / 4294967296))(7)

/** One frond: V goes from the root (1) to the tip (0). Small leaves stand on both sides of the stem. */
const frond = (u, v) => {
  const up = 1 - v, x = Math.abs(u - 0.5) * 2, side = u < 0.5 ? 0 : 0.5
  const reach = 0.98 * Math.sin(Math.PI * Math.min(0.96, 0.14 + up * 0.84) ** 0.85) ** 0.7
  const n = 19, k = (up * 1.02 - x * 0.1) * n + side, at = k - Math.floor(k) - 0.5
  const shape = 0.4 * sat(1 - (x / reach) ** 1.7) ** 0.75 * (0.88 + 0.12 * Math.sin(x * 60))
  const leaf = up < 0.1 ? -1 : (shape - Math.abs(at)) * 3, stem = (0.035 * (1.15 - up) - x * 0.5) * 60
  const vein = 1 - 0.25 * sat(1 - Math.abs(at) * 14), tip = Math.min(x / reach, 1)
  const tone = 0.8 * vein + 0.2 * Math.sin(Math.floor(k) * 12.9) * 0.4
  const c = stem > 0 ? [0.42, 0.33, 0.13] : [0.4 * tone + 0.14 * tip ** 3 + 0.16 * up, 0.5 * tone + 0.08 * tip, 0.13 * tone]
  return [...c, sat(0.5 + Math.max(leaf, stem) * 0.5)]
}

/** Writes one mesh. `mesh` has at, normal, color (linear), uv and tris. */
function glb(name, mesh, material, image) {
  const parts = [], views = []
  const add = (data) => { const at = parts.reduce((n, b) => n + b.length, 0), b = Buffer.from(data.buffer ?? data, data.byteOffset, data.byteLength); views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); parts.push(b, Buffer.alloc(-b.length & 3)); return views.length - 1 }
  const n = mesh.at.length / 3, list = (key, type) => ({ bufferView: add(new Float32Array(mesh[key])), componentType: 5126, count: n, type })
  const accessors = [list('at', 'VEC3'), list('normal', 'VEC3'), list('color', 'VEC3')]
  const attributes = { POSITION: 0, NORMAL: 1, COLOR_0: 2 }
  if (mesh.uv) { attributes.TEXCOORD_0 = 3; accessors.push(list('uv', 'VEC2')) }
  for (const [k, f] of [['min', Math.min], ['max', Math.max]]) accessors[0][k] = [0, 1, 2].map((c) => mesh.at.reduce((m, x, i) => i % 3 === c ? f(m, x) : m, k === 'min' ? 1e9 : -1e9))
  accessors.push({ bufferView: add(new Uint16Array(mesh.tris)), componentType: 5123, count: mesh.tris.length, type: 'SCALAR' })
  const doc = { asset: { version: '2.0', generator: 'games/labgrove/art.mjs' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], materials: [material],
    meshes: [{ primitives: [{ attributes, indices: accessors.length - 1, material: 0 }] }], accessors, bufferViews: views }
  if (image) { doc.images = [{ bufferView: add(image), mimeType: 'image/png' }]; doc.textures = [{ source: 0 }] }
  const bin = Buffer.concat(parts)
  doc.buffers = [{ byteLength: bin.length }]
  const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')])
  const word = (...x) => Buffer.from(new Uint32Array(x).buffer)
  writeFileSync(`${OUT}${name}.glb`, Buffer.concat([word(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a), json, word(bin.length, 0x4e4942), bin]))
  console.log(`${name}.glb: ${28 + json.length + bin.length} bytes`)
}

const fern = { at: [], normal: [], color: [], uv: [], tris: [] }
for (let i = 0; i < 11; i++) {
  const turn = i * 2.4 + rand() * 0.4, long = 0.75 + rand() * 0.35, rise = 0.75 + rand() * 0.45, steps = 7
  const out = [Math.cos(turn), Math.sin(turn)], side = [-out[1], out[0]]
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, away = long * (0.95 * t - 0.12 * t * t), y = long * (rise * t - 0.95 * t * t) + 0.02, slope = Math.atan2(rise - 1.9 * t, 0.95 - 0.24 * t)
    const normal = [-Math.sin(slope) * out[0], Math.cos(slope), -Math.sin(slope) * out[1]]
    for (const s of [-1, 1]) {
      // The two sides of a frond hang a little.
      fern.at.push(out[0] * away + side[0] * s * 0.17 * long, y - 0.02, out[1] * away + side[1] * s * 0.17 * long)
      fern.normal.push(normal[0] + side[0] * s * 0.3, normal[1], normal[2] + side[1] * s * 0.3)
      const c = 0.25 + 0.75 * sat(t * 1.8)
      fern.color.push(c, c, c)
      fern.uv.push(s * 0.5 + 0.5, 1 - t)
    }
    if (k) { const a = fern.at.length / 3 - 4; fern.tris.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
  }
}
glb('fern', fern, { alphaMode: 'MASK', alphaCutoff: 0.5, doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1, baseColorTexture: { index: 0 } } }, png(256, 512, frond))

/** A line of (radius, height, color) that turns around Y. */
const cap = { at: [], normal: [], color: [], tris: [] }
const white = [0.82, 0.74, 0.6], gill = [0.55, 0.4, 0.26], red = [0.62, 0.045, 0.02], dark = [0.4, 0.02, 0.015]
const line = [[0, 0, white], [0.05, 0, white], [0.034, 0.05, white], [0.026, 0.15, white], [0.028, 0.158, gill], [0.105, 0.142, gill], [0.112, 0.15, dark], [0.1, 0.182, red], [0.07, 0.212, red], [0.03, 0.227, red], [0, 0.23, red]]
const sides = 22
line.forEach(([r, y, c], i) => {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
  const nr = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nr, ny) || 1
  for (let j = 0; j <= sides; j++) {
    const w = j / sides * Math.PI * 2
    cap.at.push(Math.cos(w) * r, y, Math.sin(w) * r)
    cap.normal.push(Math.cos(w) * nr / l, ny / l, Math.sin(w) * nr / l)
    cap.color.push(...c)
    if (i && j) { const p = i * (sides + 1) + j, q = p - sides - 1; cap.tris.push(q - 1, p - 1, q, q, p - 1, p) }
  }
})
// White spots on the cap: small flat domes.
for (let i = 0; i < 13; i++) {
  const w = i * 2.4, r = 0.098 * Math.sqrt((i + 0.4) / 13), y = 0.231 - 0.05 * (r / 0.1) ** 2.2, size = 0.008 + rand() * 0.006, tilt = r / 0.1 * 0.9
  const n = [Math.cos(w) * Math.sin(tilt), Math.cos(tilt), Math.sin(w) * Math.sin(tilt)], u = [-Math.sin(w), 0, Math.cos(w)], v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
  const first = cap.at.length / 3
  const put = (a, b, h) => { cap.at.push(...[0, 1, 2].map((k) => [Math.cos(w) * r, y, Math.sin(w) * r][k] + u[k] * a + v[k] * b + n[k] * h)); cap.normal.push(...n); cap.color.push(0.86, 0.8, 0.7) }
  put(0, 0, 0.006)
  for (let j = 0; j < 7; j++) put(Math.cos(j / 7 * 6.2832) * size, Math.sin(j / 7 * 6.2832) * size, 0.001)
  for (let j = 0; j < 7; j++) cap.tris.push(first, first + 1 + (j + 1) % 7, first + 1 + j)
}
glb('mushroom', cap, { pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.45 } })
