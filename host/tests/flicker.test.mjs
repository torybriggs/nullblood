// `tools/lib/flicker.mjs` with drawn pictures: it finds what flickers, and a thing that only moves is no flicker.
import test from 'node:test'
import assert from 'node:assert/strict'
import { flicker, map, still } from '../../tools/lib/flicker.mjs'
import { read, write } from '../../tools/lib/png.mjs'

/** Some pictures: `color(x, y, i)` gives a gray or three colors. */
const film = (w, h, count, color) => Array.from({ length: count }, (_, i) => {
  const data = Buffer.alloc(w * h * 4, 255)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([color(x, y, i)].flat().length === 3 ? color(x, y, i) : Array(3).fill(color(x, y, i)), (y * w + x) * 4)
  return { w, h, data }
})
/** A soft pattern with no repeat. */
const cloth = (x, y) => 120 + 45 * Math.sin(x * 0.21 + Math.sin(y * 0.13) * 2) + 45 * Math.sin(y * 0.17 + x * 0.05)
const share = (...a) => flicker(film(...a)).share

test('a picture that only moves does not flicker', () => {
  assert.equal(share(160, 96, 4, (x, y, i) => cloth(x + 3 * i, y - 2 * i)), 0, 'whole pixels')
  assert(share(160, 96, 4, (x, y, i) => cloth(x + 0.5 * i, y)) < 0.001, 'half a pixel')
  assert(share(160, 96, 4, (x, y, i) => cloth(x + 0.5 * i, y + 1.3 * i)) < 0.001, 'both ways')
  assert.equal(share(160, 96, 3, (x, _, i) => (x + [1, 9, 7][i]) % 10 ? 0 : 255), 0, 'a fence of lines of one pixel')
  assert(share(192, 128, 4, (x, y, i) => cloth(x + (y < 64 ? 1 : 7) * i, y)) < 0.01, 'a near thing moves more')
  const near = flicker(film(256, 160, 4, (x, y, i) => cloth(x + (y < 96 ? 1 : 40) * i, y)))
  assert(near.share < 0.01 && near.seen > 0.5 && near.seen < 0.7, `a thing that is too fast: ${near.share}, seen ${near.seen}`)
})

test('it finds a patch that goes on and off, with its place and its picture', () => {
  const patch = (x, y, i, only) => x + 2 * i >= 100 && x + 2 * i < 120 && y >= 40 && y < 60 && (only ? i === only : i % 2)
  const found = flicker(film(192, 128, 8, (x, y, i) => cloth(x + 2 * i, y) + (patch(x, y, i) ? 40 : 0)))
  assert(Math.abs(found.share - 400 / (192 * 128)) < 0.004, `the share is ${found.share}`)
  const once = flicker(film(192, 128, 8, (x, y, i) => cloth(x + 2 * i, y) + (patch(x, y, i, 5) ? 40 : 0))), [place] = once.places
  assert.equal(place.picture, 5)
  assert(Math.abs(place.x - 100) <= 32 && Math.abs(place.y - 50) <= 32, `the place is ${place.x},${place.y}`)
  // The marks are where the patch is in the middle picture, number 4: from 92 to 112.
  const marks = [...once.heat.keys()].filter((n) => once.heat[n]).map((n) => n % 192)
  assert(Math.min(...marks) >= 90 && Math.max(...marks) <= 113, `the marks go from ${Math.min(...marks)} to ${Math.max(...marks)}`)
})

test('two colors of one brightness flicker', () => {
  assert(share(160, 96, 5, (x, y, i) => x > 60 && x < 90 && y > 30 && y < 60 ? i % 2 ? [255, 0, 0] : [0, 75, 0] : [cloth(x, y), 90, 90]) > 0.04)
})

test('all places are in the picture and on the map', () => {
  const small = film(65, 65, 3, (x, y, i) => x === 64 && y === 64 && i === 1 ? 255 : 0), [place] = flicker(small).places
  assert.deepEqual([place.x, place.y], [64, 64])
  const dots = film(400, 300, 3, (x, y, i) => i === 1 && [[16, 16], [380, 16], [200, 150], [16, 280], [380, 280]].some(([a, b]) => Math.hypot(x - a, y - b) < 6) ? 255 : 30), found = flicker(dots)
  assert.equal(found.places.length, 5)
  const picture = map(dots, found)
  assert.deepEqual([picture.w, picture.h], [400, 300 + 5 * 88])
  for (let i = 0; i < 5; i++) assert(picture.data.subarray((300 + i * 88 + 8) * 1600, (300 + (i + 1) * 88) * 1600).includes(255), `place ${i} is not on the map`)
  assert.deepEqual(read(write(picture)), { w: picture.w, h: picture.h, data: picture.data })
})

test('a second copy of a picture is still', () => {
  const [a, b] = film(40, 40, 2, (x, y, i) => cloth(x, y) + 4 * i), [c] = film(40, 40, 1, (x, y) => cloth(x, y) + (x === 7 && y === 7 ? 30 : 0))
  assert(still(a, b) && !still(a, c))
})

test('a camera that is too fast is an error, with its picture', () => {
  const ways = [0, 5, 25, 30], run = (sign) => () => flicker(film(192, 128, 4, (x, y, i) => cloth(x + sign * ways[i], y)))
  for (const sign of [1, -1]) assert.throws(run(sign), { fast: 1, message: /16 pixels/ })
})
