// Pixels that go up and down again in three pictures of a slow camera: `tools/flicker`.

/** A change of a color of less than this many steps, of 255, is no flicker. */
const LEAST = 10
/** Things at different distances move by different ways, so each square of this many pixels has its own. */
const PART = 32
/** The camera moves by this many pixels in a picture at most. */
const FAR = 16
/** A thing near the camera moves by this many pixels more than the rest, at most. */
const NEAR = 24
/** A smaller part of a pixel is no move. */
const SLIP = 0.15

const gray = ({ data }) => Uint8Array.from({ length: data.length / 4 }, (_, i) => (data[i * 4] * 54 + data[i * 4 + 1] * 183 + data[i * 4 + 2] * 19) >> 8)

/** How different `a` in this box and `b` are, if `b` moved by this way. Each row starts at another column, so the points miss no thin line. */
function misfit(a, b, W, H, [x0, y0, x1, y1], dx, dy, step) {
  let sum = 0, n = 0, all = 0
  for (let y = y0, row = 0; y < y1; y += step, row++) for (let x = x0 + row * 7919 % step; x < x1; x += step) {
    all++
    if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) { sum += Math.abs(a[y * W + x] - b[(y + dy) * W + x + dx]); n++ }
  }
  return n * 2 > all ? sum / n : Infinity // Half of it must be in both pictures.
}

/** The way with the smallest difference: from `at` by `far` pixels at most to each side. */
function best(a, b, W, H, box, at, far, step) {
  let found = [Infinity, ...at]
  for (let dy = at[1] - far; dy <= at[1] + far; dy++) for (let dx = at[0] - far; dx <= at[0] + far; dx++) {
    // The same place is as good in a flat part, so the way of the camera wins there.
    const score = misfit(a, b, W, H, box, dx, dy, step) + 0.02 * (Math.abs(dx - at[0]) + Math.abs(dy - at[1]))
    if (score < found[0]) found = [score, dx, dy]
  }
  return found
}

/** The way of one square from picture `a` to picture `b`: whole pixels, and the part of a pixel that is left. Nothing if it goes too far to follow. */
function way(a, b, W, H, box, camera) {
  let [score, dx, dy] = best(a, b, W, H, box, camera, 3, 2)
  if (score > 4) { // A thing near the camera moves much more than the rest.
    const other = best(a, b, W, H, box, camera, NEAR, 3)
    if (other[0] < score * 0.6) {
      // It fits better there, but not well, or the true way is probably longer.
      if (other[0] > 8 || Math.max(Math.abs(other[1] - camera[0]), Math.abs(other[2] - camera[1])) === NEAR) return
      [, dx, dy] = best(a, b, W, H, box, other.slice(1), 1, 2)
    }
  }
  const middle = misfit(a, b, W, H, box, dx, dy, 2)
  if (middle === Infinity) return
  const rest = (before, after) => { const top = Math.max(before, after); return top > middle && top < Infinity ? Math.max(-0.5, Math.min(0.5, (before - after) / (top - middle) / 2)) : 0 }
  return [dx, dy, rest(misfit(a, b, W, H, box, dx - 1, dy, 2), misfit(a, b, W, H, box, dx + 1, dy, 2)), rest(misfit(a, b, W, H, box, dx, dy - 1, 2), misfit(a, b, W, H, box, dx, dy + 1, 2))]
}

/** How far a color is from all pixels that touch this place: above them, below them (negative), or 0. */
function beyond({ data, w, h }, x, y, k, color) {
  const l = Math.floor(x + SLIP), r = Math.ceil(x - SLIP), t = Math.floor(y + SLIP), b = Math.ceil(y - SLIP)
  let low = 255, high = 0
  for (const v of t === b ? [t] : [t, b]) for (const u of l === r ? [l] : [l, r]) {
    const c = data[(Math.max(0, Math.min(h - 1, v)) * w + Math.max(0, Math.min(w - 1, u))) * 4 + k]
    low = Math.min(low, c); high = Math.max(high, c)
  }
  return color > high ? color - high : color < low ? color - low : 0
}

/** How far the middle goes above both others, or below both. */
const peak = (f, g, h) => g > f === g > h ? Math.min(Math.abs(g - f), Math.abs(g - h)) : 0

/** Is it the same picture again? A recording of a slow page has such pictures. */
export const still = (a, b) => a.data.every((c, i) => Math.abs(c - b.data[i]) <= LEAST)

/**
 * `pictures`: three or more, one after the other, each with `w`, `h` and `data`. A thing flickers if it changes for one picture and then goes back.
 * `share`: the part of the pixels that do it in a picture, from 0 to 1. A pixel that left the picture, or a near thing that is too fast, does not count.
 * `seen`: the part of the pixels that count.
 * A camera that is too fast is an error, and its `fast` is the number of the picture before the move.
 * `heat`: how much each pixel of the middle picture does it, for a map. `places`: the worst first, each with the number of its picture.
 */
export function flicker(pictures, most = 5) {
  const { w: W, h: H } = pictures[0] ?? {}, wide = Math.ceil(W / PART), high = Math.ceil(H / PART)
  if (pictures.length < 3) throw Error('flicker needs three pictures or more, one after the other')
  if (pictures.some((p) => p.w !== W || p.h !== H)) throw Error('the pictures do not have one size')
  const list = pictures.map(gray), step = Math.max(5, Math.round(Math.sqrt(W * H / 12000)))
  const cameras = list.slice(1).map((b, i) => best(list[i], b, W, H, [0, 0, W, H], [0, 0], FAR, step).slice(1))
  // At the end of the search the true way is probably longer, and then everything looks like flicker.
  const fast = cameras.findIndex(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) === FAR)
  if (fast >= 0) throw Object.assign(Error(`the camera moves ${FAR} pixels or more`), { fast })
  // Where a pixel of each picture is in the middle one.
  const gone = [[0, 0]]
  for (const [x, y] of cameras) gone.push([gone.at(-1)[0] + x, gone.at(-1)[1] + y])
  const shifts = gone.map(([x, y]) => [gone[list.length >> 1][0] - x, gone[list.length >> 1][1] - y])
  const heat = new Float32Array(W * H), worst = Array.from({ length: wide * high }, () => ({ sum: 0, pixels: 0 }))
  let all = 0, compared = 0
  for (let i = 1; i < list.length - 1; i++) for (let k = 0; k < worst.length; k++) {
    const left = k % wide * PART, top = Math.floor(k / wide) * PART, box = [left, top, Math.min(left + PART, W), Math.min(top + PART, H)], [mx, my] = shifts[i]
    const before = way(list[i], list[i - 1], W, H, box, cameras[i - 1].map((d) => -d)), after = way(list[i], list[i + 1], W, H, box, cameras[i])
    if (!before || !after) continue
    const [ax, ay, au, av] = before, [cx, cy, cu, cv] = after, [f, g, h] = [pictures[i - 1], pictures[i], pictures[i + 1]]
    let sum = 0, pixels = 0
    for (let y = Math.max(top, -ay, -cy); y < Math.min(box[3], H - ay, H - cy); y++) for (let x = Math.max(left, -ax, -cx); x < Math.min(box[2], W - ax, W - cx); x++) {
      const n = (y * W + x) * 4, p = ((y + ay) * W + x + ax) * 4, q = ((y + cy) * W + x + cx) * 4
      compared++
      let jump = 0
      for (let c = 0; c < 3; c++) {
        let up = peak(f.data[p + c], g.data[n + c], h.data[q + c])
        // Fine detail that moves by a part of a pixel also changes. Then it stays between the pixels that it came from.
        if (up > LEAST) {
          const one = beyond(f, x + ax + au, y + ay + av, c, g.data[n + c]), two = beyond(h, x + cx + cu, y + cy + cv, c, g.data[n + c])
          up = one > 0 === two > 0 ? Math.min(up, Math.abs(one), Math.abs(two)) : 0
        }
        jump = Math.max(jump, up)
      }
      if (jump <= LEAST) continue
      sum += jump; pixels++
      if (x + mx >= 0 && x + mx < W && y + my >= 0 && y + my < H) heat[(y + my) * W + x + mx] += jump
    }
    all += pixels
    if (sum > worst[k].sum) worst[k] = { sum, pixels, picture: i, before, after, shift: shifts[i], x: (box[0] + box[2]) >> 1, y: (box[1] + box[3]) >> 1 }
  }
  const places = []
  for (const p of worst.filter((p) => p.pixels).sort((a, b) => b.sum - a.sum)) {
    if (places.length === most) break
    if (places.every((o) => Math.max(Math.abs(o.x - p.x), Math.abs(o.y - p.y)) > 2.5 * PART)) places.push(p)
  }
  return { share: compared ? all / compared : 0, seen: compared / (W * H * (list.length - 2)), heat, places }
}

/** The dark middle picture with red marks and a box around each place. Below it, each place three times: the picture before, its own, and the next. */
export function map(pictures, { heat, places }) {
  const { w: W, h: H } = pictures[0], middle = pictures[pictures.length >> 1].data, size = 40, zoom = Math.max(2, Math.floor(W / Math.max(places.length, 3) / (3 * size + 8)))
  const group = 3 * size * zoom + 8, line = Math.max(1, Math.floor((W + 8) / group)), row = size * zoom + 8
  const out = { w: W, h: H + Math.ceil(places.length / line) * row }
  out.data = Buffer.alloc(W * out.h * 4, 255)
  const put = (x, y, r, g, b) => { if (x >= 0 && x < W && y >= 0 && y < out.h) out.data.set([r, g, b], (y * W + x) * 4) }
  for (let n = 0; n < W * H; n++) { const m = Math.min(255, heat[n] * 6), d = n * 4; put(n % W, Math.floor(n / W), Math.min(255, middle[d] * 0.4 + m), middle[d + 1] * 0.4, middle[d + 2] * 0.4) }
  for (const [i, p] of places.entries()) {
    const bx = p.x + p.shift[0], by = p.y + p.shift[1], x0 = i % line * group, y0 = H + 8 + Math.floor(i / line) * row
    for (let k = -size / 2; k <= size / 2; k++) for (const [x, y] of [[k, -size / 2], [k, size / 2], [-size / 2, k], [size / 2, k]]) if (by + y < H) put(bx + x, by + y, 255, 230, 80)
    for (const [part, [dx, dy]] of [p.before, [0, 0], p.after].entries()) for (let y = 0; y < size * zoom; y++) for (let x = 0; x < size * zoom; x++) {
      const sx = Math.min(W - 1, Math.max(0, p.x + dx - size / 2 + Math.floor(x / zoom))), sy = Math.min(H - 1, Math.max(0, p.y + dy - size / 2 + Math.floor(y / zoom))), d = (sy * W + sx) * 4
      put(x0 + part * size * zoom + x, y0 + y, ...pictures[p.picture + part - 1].data.subarray(d, d + 3))
    }
  }
  return out
}
