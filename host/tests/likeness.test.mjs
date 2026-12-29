// node --test host/tests/likeness.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { anglesOf, differ, figure, frameOf, mirror, onFrame, place, reportOf, shiftOf, solve, square } from '../../tools/lib/likeness.mjs'

// A head of balls, in meters: a skull, a nose at the front, a knot at the back and two ears.
const BALLS = [[0, 1.6, 0, 0.1], [0, 1.58, 0.105, 0.02], [0, 1.68, -0.09, 0.03], [0.1, 1.6, 0, 0.025], [-0.1, 1.6, 0, 0.025]]
const NOSE = [0, 1.58, 0.125], EAR = [0.1, 1.6, 0]
const right = ([x, , z], a) => x * Math.cos(a * Math.PI / 180) - z * Math.sin(a * Math.PI / 180)

/** A picture with these views in a row. `scale` is pixels for one meter. The background becomes darker to one side, as in many pictures. */
function draw(angles, { scale = 1000, shift = 0, balls = BALLS, cell = 400, h = 400 } = {}) {
  const w = cell * angles.length, data = new Uint8ClampedArray(w * h * 4)
  const axis = angles.map((_, i) => cell * (i + 0.5) + shift), row = (y) => h / 2 - (y - 1.6) * scale
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = Math.floor(x / cell), u = (x + 0.5 - axis[i]) / scale, v = 1.6 - (y + 0.5 - h / 2) / scale
    const hit = balls.some((b) => Math.hypot(u - right(b, angles[i]), v - b[1]) < b[3])
    data.set(hit ? [120, 70, 50, 255] : [220 - y / 20, 220 - y / 20, 220 - y / 20, 255], (y * w + x) * 4)
  }
  const marks = Object.fromEntries(angles.map((a, i) => [a, {
    ...(a % 180 ? {} : { top: [axis[i], row(1.71)], low: [axis[i], row(1.5)] }),
    ...(a <= 90 || a === 315 || a === 270 ? { nose: [axis[i] + right(NOSE, a) * scale, row(NOSE[1])] } : {}),
    ...(a <= 180 ? { ear: [axis[i] + right(EAR, a) * scale, row(EAR[1])] } : {}),
  }]))
  return { sheet: { name: angles.join('-') + '.png', angles, mask: figure({ data, width: w, height: h }), w, h }, marks, axis }
}
const HEIGHTS = { heights: { top: 1.71, low: 1.5 } }
/** The outlines of the views on the grid. */
function outlines(p, reach = 0.16) {
  const placed = place([p.sheet], { ...HEIGHTS, ...p.marks }), f = frameOf(reach, 1.45, 1.75, 300)
  return { placed, f, of: (a) => onFrame(placed.views.find((v) => v.angle === a), f) }
}
const wrong = (a, b, f) => differ(a, b, f, 1.5, 1.71)

test('the name of a picture gives its angles', () => {
  assert.deepEqual(anglesOf('90.png'), [90])
  assert.deepEqual(anglesOf('0-45-90-135.JPG'), [0, 45, 90, 135])
  assert.deepEqual(anglesOf('marks.json'), [])
  assert.deepEqual(anglesOf('front.png'), [])
})

test('the figure is what the background does not reach', () => {
  const { sheet } = draw([0])
  assert.equal(sheet.mask[200 * 400 + 200], 1)
  assert.equal(sheet.mask[0], 0)
  assert.equal(sheet.mask[399 * 400 + 5], 0, 'the darker foot of the background')
})

test('another size and another place of the same concept are no difference', () => {
  const a = outlines(draw([0, 90])), b = outlines(draw([0, 90], { scale: 1300, shift: 23, cell: 500, h: 500 }))
  for (const angle of [0, 90]) assert.ok(wrong(a.of(angle), b.of(angle), a.f).part < 0.03, `${angle}`)
})

test('a nose that is one square too short is a difference in the square of the nose', () => {
  const a = outlines(draw([0, 90])), nose = square(a.f, right(NOSE, 90) + 0.005, 1.58)
  const short = draw([0, 90], { balls: BALLS.map((b, i) => i === 1 ? [0, 1.58, 0.085, 0.02] : b) })
  // The axis stays: in the tool the model has no part in it.
  for (const [k, v] of Object.entries(draw([0, 90]).axis)) short.marks[k * 90].axis = v
  for (const [k, v] of Object.entries(draw([0, 90]).axis)) a.placed.views[k].axis = v
  const d = wrong(a.of(90), outlines(short).of(90), a.f)
  assert.ok(d.part > 0.01)
  assert.ok(d.few.includes(nose), `${d.few} has ${nose}`)
  assert.deepEqual(d.much, [])
})

test('all eight views find the axis, and the landmarks have their places', () => {
  const p = draw([0, 45, 90, 135, 180, 225, 270, 315])
  const { placed } = outlines(p)
  // The rule for z = 0 is the middle of the outline from the side.
  const back = (Math.max(...BALLS.map((b) => b[2] + b[3])) + Math.min(...BALLS.map((b) => b[2] - b[3]))) / 2
  const nose = solve(placed.points).nose
  assert.ok(Math.abs(nose.y - NOSE[1]) < 0.002)
  assert.ok(Math.abs(nose.z - (NOSE[2] - back)) < 0.003, `${nose.z}`)
  assert.ok(nose.differ < 0.004, `${nose.differ}`)
})

test('a picture that says 45 and is drawn from 30 gets its real angle, also from the right side of the face', () => {
  const p = draw([0, 90, 30, 330])
  p.sheet.angles = [0, 90, 45, 315]
  const at = p.axis[3], side = ([x, y, z]) => [at + right([-x, y, z], 330) * 1000, 200 - (y - 1.6) * 1000]
  const cheek = [0.05, 1.57, 0.08]
  const marks = { 0: p.marks[0], 90: p.marks[90], 45: p.marks[30], 315: { nose: [at + right(NOSE, 330) * 1000, 220], ear_right: side(EAR), cheek_right: side(cheek) } }
  marks[0].cheek = [p.axis[0] + 50, 230]
  marks[90].cheek = [p.axis[1] - 80, 230]
  marks[45].cheek = [p.axis[2] + right(cheek, 30) * 1000, 230]
  const { placed, f, of } = outlines({ ...p, marks })
  assert.ok(Math.abs(placed.views.find((v) => v.angle === 45).from - 30) <= 1.5, `${placed.views.map((v) => v.from)}`)
  assert.ok(Math.abs(placed.views.find((v) => v.angle === 315).from - 330) <= 1.5, `${placed.views.map((v) => v.from)}`)
  assert.match(reportOf(placed, f, of).join('\n'), /45 is really drawn from about (29|3[01])/)
})

test('from the other side an outline is its mirror picture, and a view that looks the wrong way gets a warning', () => {
  const good = outlines(draw([90, 270, 0, 180])), bad = draw([90, 90, 0, 180])
  assert.ok(wrong(good.of(90), mirror(good.of(270), good.f), good.f).part < 0.03)
  bad.sheet.angles = [90, 270, 0, 180]
  const b = outlines(bad)
  assert.match(reportOf(b.placed, b.f, b.of).join('\n'), /! 270 looks the same way as 90/)
  assert.doesNotMatch(reportOf(good.placed, good.f, good.of).join('\n'), /looks the same way/)
})

test('a wrong marks.json says what it needs', () => {
  const { sheet, marks } = draw([0])
  assert.throws(() => place([{ ...sheet }], marks), /"heights"/)
  assert.throws(() => place([{ ...sheet }], { heights: { crown: 1.7, chin: 1.5 } }), /"chin" in any view/)
  assert.throws(() => place([{ ...sheet, angles: [0, 90] }], { ...HEIGHTS, ...marks }), /1 figures side by side/)
})

test('landmarks that do not decide the angle say so, and a given axis counts', () => {
  // Three points on one line as seen from above: from 30 and from 60 degrees they are almost the same.
  const points = [[0, 1.58, 0.098], [0.039, 1.6, 0.06], [0.098, 1.62, 0]], p = draw([0, 90, 60])
  p.sheet.angles = [0, 90, 45]
  const marks = Object.fromEntries([[0, 0], [90, 90], [45, 60]].map(([name, a], i) => [name, { axis: p.axis[i], top: p.marks[0].top, low: p.marks[0].low, ...Object.fromEntries(points.map((q, k) => [`p${k}`, [Math.round(p.axis[i] + right(q, a) * 1000), 400 - q[1] * 125]])) }]))
  assert.equal(place([{ ...p.sheet }], { ...HEIGHTS, ...marks }).views[1].from, 60)
  delete marks[45].axis
  const { placed, f, of } = outlines({ ...p, marks })
  assert.match(reportOf(placed, f, of).join('\n'), /! The landmarks of 45 do not decide its angle/)
})

test('the front and the side decide, and a diagonal view alone gives no x and no z', () => {
  const nose = solve({ nose: [[0, 0, 1.6, 0, 1], [90, -0.1, 1.6, 90, 1], [45, 0, 1.6, 45, 1]] }).nose
  assert.ok(Math.abs(nose.x) < 1e-9 && Math.abs(nose.z - 0.1) < 1e-9)
  assert.ok(nose.differ > 0.07)
  const far = solve({ far: [[45, 0.0707, 1.6, 45, 1], [225, -0.0707, 1.6, 225, 1]] }).far
  assert.equal(far.x, undefined)
  assert.equal(far.z, undefined)
})

test('a picture with an unknown scale stops', () => {
  const a = draw([0]), b = draw([90], { scale: 1700, cell: 700, h: 700 })
  assert.throws(() => place([a.sheet, b.sheet], { ...HEIGHTS, 0: a.marks[0], 90: { top: [1, 2] } }), /its scale is not known/)
  const cut = draw([0], { balls: [...BALLS, [0, 1.3, 0, 0.15]] })
  assert.throws(() => place([cut.sheet], { heights: { crown: 1.7, sole: 0 } }), /cut at the lower edge/)
})

test('a gap that the figure encloses is background, and a transparent picture has its own outline', () => {
  const size = 100, data = new Uint8ClampedArray(size * size * 4)
  const paint = (background, body) => { for (let i = 0; i < size * size; i++) { const r = Math.hypot(i % size - 50, (i / size | 0) - 50); data.set(r > 20 && r < 40 ? body : background, i * 4) } return figure({ data, width: size, height: size }) }
  for (const m of [paint([210, 210, 210, 255], [90, 50, 40, 255]), paint([0, 0, 0, 0], [0, 0, 0, 255])]) assert.deepEqual([m[50 * size + 50], m[50 * size + 20], m[0]], [0, 1, 0])
})

test('a model that stands in a wrong place says so, with the way to move it', () => {
  const all = [0, 90, 180, 270], a = outlines(draw(all)), at = (dx, dz) => outlines({ ...draw(all, { balls: BALLS.map(([x, y, z, r]) => [x + dx, y, z + dz, r]) }) })
  /** The model is `BALLS` in another place. The axis of the concept does not move with it. */
  const report = (dx, dz) => { const m = at(dx, dz); for (const v of m.placed.views) v.axis = a.placed.views.find((o) => o.angle === v.angle).axis; return reportOf(a.placed, a.f, m.of).join('\n') }
  assert.match(report(0, -0.015), /! The whole model stands 1[456] mm too far back\. Move all of it by z \+ 0\.01[456]/)
  assert.match(report(0, 0.015), /1[456] mm too far to the front\. Move all of it by z - 0\.01[456]/)
  assert.match(report(0.015, 0), /1[456] mm too far to its left side\. Move all of it by x - 0\.01[456]/)
  assert.doesNotMatch(report(0, 0), /whole model/)
  const m = at(0, 0), short = draw(all, { balls: BALLS.map((b, i) => i === 1 ? [0, 1.58, 0.085, 0.02] : b) }), s = outlines(short)
  for (const v of s.placed.views) v.axis = m.placed.views.find((o) => o.angle === v.angle).axis
  assert.doesNotMatch(reportOf(a.placed, a.f, s.of).join('\n'), /whole model/, 'a short nose is not a wrong place')
  assert.equal(shiftOf(a.of(0), a.of(0), a.f, 1.5, 1.71).shift, 0)
})

test('the report gives the edges of the concept and the model in meters', () => {
  const a = outlines(draw([0, 90])), b = outlines(draw([0, 90], { balls: BALLS.slice(0, 3) }))
  const rows = reportOf(a.placed, a.f, b.of).filter((l) => /^    row/.test(l)), at = rows.find((l) => /y  1\.610/.test(l))
  // At 1.61 m the ears reach 0.123, and the model has no ears: 0.099.
  assert.match(at, /x -0\.12\d \(-0\.(099|100)\) to  0\.12\d \( 0\.(099|100)\)   z /, rows.join('\n'))
  assert.equal(rows.length, 10)
})
