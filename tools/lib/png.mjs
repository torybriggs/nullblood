// A PNG file from a function: for art that comes from code (`games/*/art.mjs`).
import { crc32, deflateSync } from 'node:zlib'

/** `texel(u, v)` gives red, green, blue and alpha from 0 to 1. V goes down. */
export function png(w, h, texel) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) texel((x + 0.5) / w, (y + 0.5) / h).forEach((c, k) => { raw[y * (w * 4 + 1) + 1 + x * 4 + k] = Math.min(1, Math.max(0, c)) * 255 })
  const part = (type, body) => {
    const out = Buffer.alloc(body.length + 12)
    out.writeUInt32BE(body.length, 0); out.write(type, 4); body.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))])
}
