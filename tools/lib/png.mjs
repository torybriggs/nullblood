// PNG files with no package: art that comes from code (`games/*/art.mjs`), and pictures that a tool reads and writes.
import { crc32, deflateSync, inflateSync } from 'node:zlib'

/** `texel(u, v)` gives red, green, blue and alpha from 0 to 1. V goes down. */
export function png(w, h, texel) {
  const out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) texel((x + 0.5) / w, (y + 0.5) / h).forEach((c, k) => { out[(y * w + x) * 4 + k] = Math.min(1, Math.max(0, c)) * 255 })
  return write({ w, h, data: out }, 9)
}

/** The file of a picture. `data` has 4 bytes for each pixel. */
export function write({ w, h, data }, level = 6) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) raw.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1)
  const part = (type, body) => {
    const out = Buffer.alloc(body.length + 12)
    out.writeUInt32BE(body.length, 0); out.write(type, 4); body.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw, { level })), part('IEND', Buffer.alloc(0))])
}

/** The picture in a file from a canvas: 8 bits for each color, with or without alpha, not interlaced. */
export function read(file) {
  const [w, h, depth, type, lace] = [file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25], file[28]]
  if (depth !== 8 || (type !== 6 && type !== 2) || lace) throw Error('this PNG is not from a canvas: it must have 8 bits for each color, and no palette')
  const bytes = []
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12) if (file.toString('latin1', at + 4, at + 8) === 'IDAT') bytes.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)))
  const raw = inflateSync(Buffer.concat(bytes)), n = type === 6 ? 4 : 3, row = w * n, line = Buffer.alloc(row), up = Buffer.alloc(row), data = Buffer.alloc(w * h * 4, 255)
  for (let y = 0; y < h; y++) {
    const start = y * (row + 1), filter = raw[start]
    for (let x = 0; x < row; x++) {
      const a = x < n ? 0 : line[x - n], b = up[x], c = x < n ? 0 : up[x - n]
      let guess = [0, a, b, (a + b) >> 1][filter]
      if (filter === 4) { const p = Math.abs(b - c), q = Math.abs(a - c), r = Math.abs(a + b - 2 * c); guess = p <= q && p <= r ? a : q <= r ? b : c }
      line[x] = raw[start + 1 + x] + guess
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < n; k++) data[(y * w + x) * 4 + k] = line[x * n + k]
    line.copy(up)
  }
  return { w, h, data }
}
