// A model beside its concept from eight sides, on one grid: `tools/model --turn --ref FOLDER`. It runs in the page of the look sheet (`sheet.mjs`),
// and the parts with no canvas run in Node too (`host/tests/likeness.test.mjs`).
// All places are in meters in the space of the model. A view of `angle` degrees has the camera at (sin, 0, cos) of it: 0 is the front, and at 90 the nose points left.
export const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315]
const BANDS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]
const radians = (a) => a * Math.PI / 180
const middle = (list) => { const s = [...list].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2 }
const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length

/** The angles in the name of a picture: `90.png` has one view, `0-45-90-135.png` has four in a row. No angles: not a picture of the concept. */
export function anglesOf(file) {
  const m = /^(\d+(?:-\d+)*)\.(?:png|jpe?g|webp)$/i.exec(file)
  return m ? m[1].split('-').map(Number) : []
}

/** 1 where the figure is: all that the plain background does not reach from the edges of the picture. */
export function figure({ data, width: w, height: h }) {
  const at = (i, k) => data[i * 4 + k], edge = []
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1)
  // A picture with a transparent background has its outline in it.
  if (edge.some((i) => at(i, 3) < 128)) return Uint8Array.from({ length: w * h }, (_, i) => at(i, 3) > 127 ? 1 : 0)
  const plain = [0, 1, 2].map((k) => middle(edge.map((i) => at(i, k))))
  const far = (i, c) => Math.max(...c.map((v, k) => Math.abs(at(i, k) - v)))
  const mask = new Uint8Array(w * h).fill(1)
  /** Takes all pixels that `good` allows, from these ones. It gives them. */
  const spread = (from, good) => {
    const all = []
    const take = (i, c) => { if (mask[i] && good(i, c)) { mask[i] = 0; all.push(i) } }
    for (const i of from) take(i, plain)
    for (let n = 0; n < all.length; n++) {
      const i = all[n], x = i % w, c = [at(i, 0), at(i, 1), at(i, 2)]
      if (x) take(i - 1, c)
      if (x < w - 1) take(i + 1, c)
      if (i >= w) take(i - w, c)
      if (i < w * (h - 1)) take(i + w, c)
    }
    return all
  }
  // The background can change slowly. The figure starts with a step.
  spread(edge, (i, c) => far(i, plain) <= 48 && far(i, c) <= 10)
  // Background that the figure encloses: between an arm and the body.
  for (let i = 0; i < w * h; i++) if (mask[i] && far(i, plain) <= 12) {
    const hole = spread([i], (n) => far(n, plain) <= 12)
    if (hole.length < w * h * 0.0003) for (const n of hole) mask[n] = 2 // Too small: a light in an eye. 2: seen.
  }
  return mask.map((x) => x ? 1 : 0)
}

/** The figures in a row, from left to right: the columns of each. It leaves out specks. */
export function figuresOf(mask, w, h) {
  const all = []
  let from = -1, area = 0
  for (let x = 0; x <= w; x++) {
    let n = 0
    if (x < w) for (let y = 0; y < h; y++) n += mask[y * w + x]
    if (n && from < 0) { from = x; area = 0 }
    area += n
    if (!n && from >= 0) { all.push({ left: from, right: x, area }); from = -1 }
  }
  const most = Math.max(0, ...all.map((f) => f.area))
  return all.filter((f) => f.area > most * 0.05)
}

/** The box around the figure between two rows. */
function boxOf(v, top, bottom) {
  let [x0, x1] = [Infinity, -Infinity]
  for (let y = Math.max(0, Math.ceil(top)); y < Math.min(v.h, bottom); y++) for (let x = v.left; x < v.right; x++) if (v.mask[y * v.w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1) }
  return [x0, x1]
}

/**
 * Gives each view its scale and its axis. `sheets` are pictures: `{ mask, w, h, angles }`. `marks` is `marks.json`:
 * `heights` has two names with their heights in meters, and each angle has the places of its landmarks in pixels.
 * All views of one picture have one scale. The model has no part in it, so the concept does not move while the model changes.
 */
export function place(sheets, marks) {
  const names = Object.entries(marks.heights ?? {}).sort((a, b) => b[1] - a[1])
  if (names.length !== 2 || !(names[0][1] > names[1][1])) throw Error('marks.json needs "heights" with two names and their heights in meters, such as { "crown": 1.72, "chin": 1.49 }')
  const [[high, top], [low, bottom]] = names, views = []
  for (const s of sheets) {
    const found = figuresOf(s.mask, s.w, s.h)
    const boxes = s.angles.length === 1 && found.length ? [{ left: found[0].left, right: found.at(-1).right }] : found
    if (boxes.length !== s.angles.length) throw Error(`${s.name} has ${boxes.length} figures side by side, and its name says ${s.angles.length}. Each figure needs free background around it`)
    s.views = boxes.map((b, i) => ({ ...s, ...b, views: undefined, angle: s.angles[i], own: marks[s.angles[i]] ?? {} }))
    const rows = s.views.map((v) => {
      let [first, last] = [s.h, 0]
      for (let y = 0; y < s.h; y++) for (let x = v.left; x < v.right; x++) if (s.mask[y * s.w + x]) { first = Math.min(first, y); last = y + 1 }
      return { crown: first, sole: last }
    })
    // A name with no place in this picture: the outline knows the crown and the soles.
    const row = (name) => {
      const given = s.views.filter((v) => v.own[name]).map((v) => v.own[name][1])
      return given.length ? mean(given) : rows[0][name] === undefined ? undefined : middle(rows.map((r) => r[name]))
    }
    s.high = row(high); s.low = row(low)
    if (low === 'sole' && !s.views.some((v) => v.own.sole) && rows.some((r) => r.sole >= s.h)) throw Error(`the figure in ${s.name} is cut at the lower edge, so its outline has no soles. Use another landmark for the lower height, such as "chin" or "belt"`)
    if (s.high === undefined) throw Error(`marks.json has no place for "${high}" in ${s.name}`)
    views.push(...s.views)
  }
  const long = sheets.filter((s) => s.low !== undefined).map((s) => s.low - s.high)
  if (!long.length) throw Error(`marks.json has no place for "${low}" in any view`)
  if (long.some((x) => x <= 0)) throw Error(`"${high}" must be above "${low}" in each picture`)
  const guessed = sheets.filter((s) => s.low === undefined).map((s) => s.name)
  for (const s of sheets) if (s.low === undefined && !sheets.some((o) => o.low !== undefined && o.w === s.w && o.h === s.h)) throw Error(`${s.name} has no mark for "${low}", and no other picture has its size, so its scale is not known. Mark "${low}" in it`)
  const get = (angle) => views.find((v) => v.angle === angle)
  for (const v of views) {
    const s = sheets.find((x) => x.angles.includes(v.angle)), size = s.low === undefined ? mean(long) : s.low - s.high
    v.scale = size / (top - bottom)
    v.row = s.high; v.height = top
    v.side = v.own.flip ? -1 : 1
    v.box = boxOf(v, s.high, s.high + size)
    v.marks = Object.entries(v.own).filter(([n, p]) => Array.isArray(p) && n !== high && n !== low) // Of these two only the row counts.
    if (v.own.axis !== undefined) v.axis = v.own.axis
    else if (v.angle % 90 === 0) {
      // The rule of this tool: x = 0 and z = 0 are the middle of the outline. From the front, two ears tell it better: a thing in one hand moves the outline.
      const pairs = v.angle % 180 ? [] : v.marks.filter(([n]) => v.own[n + '_right'])
      v.axis = pairs.length ? mean(pairs.map(([n, p]) => (p[0] + v.own[n + '_right'][0]) / 2)) : (v.box[0] + v.box[1]) / 2
    }
  }
  // The front and the side decide where a landmark is. Then the landmarks of each other view tell from where it is really drawn: a picture "from 45 degrees" is often one from 30.
  const known = solve(learn(views.filter((v) => v.angle % 90 === 0)))
  for (const v of views) {
    v.from = v.own.from ?? v.angle // `from` is the real angle.
    const seen = v.angle % 90 ? v.marks.filter(([n]) => { const k = known[sideOf(n)[0]]; return k?.x !== undefined && k.z !== undefined }) : []
    v.alone = seen.length === 1 && v.own.from === undefined
    v.loose = v.angle % 90 && !seen.length && v.own.axis === undefined
    const axisAt = (from) => seen.map(([n, p]) => p[0] - v.side * across(known[sideOf(n)[0]], from, sideOf(n)[1]) * v.scale)
    if (seen.length > 1 && v.own.from === undefined) {
      // How far the marks are from this angle, in pixels. A person or an agent reads a pixel with a fault of about 1.5.
      const fault = (from) => { const a = axisAt(from), m = v.own.axis ?? mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) }
      const all = Array.from({ length: 121 }, (_, i) => v.angle - 30 + i / 2), best = Math.min(...all.map(fault)), can = all.filter((a) => fault(a) <= best + 1.5)
      v.range = [can[0], can.at(-1)]
      // The name of the picture is right until the marks say something else.
      v.turned = !can.includes(v.angle)
      if (v.turned) v.from = can.reduce((a, b) => fault(b) < fault(a) ? b : a)
    }
    if (seen.length && v.axis === undefined) v.axis = mean(axisAt(v.from))
  }
  for (const v of views.filter((v) => v.axis === undefined)) {
    // From opposite sides, with no perspective, an outline is its own mirror picture.
    const o = get((v.angle + 180) % 360)
    v.axis = (v.box[0] + v.box[1]) / 2 + (o?.axis === undefined ? 0 : v.side * o.side * ((o.box[0] + o.box[1]) / 2 - o.axis) / o.scale * v.scale)
  }
  const points = learn(views)
  return { views: views.sort((a, b) => a.angle - b.angle), points, high, low, top, bottom, guessed }
}

/** `ear_right` is the mirror picture of `ear`, which is at the left side of the figure. */
const sideOf = (name) => name.endsWith('_right') ? [name.slice(0, -6), -1] : [name, 1]
/** How far right a point is in the picture of a view. */
const across = (p, angle, side = 1) => side * (p.x ?? 0) * Math.cos(radians(angle)) - (p.z ?? 0) * Math.sin(radians(angle))
/** The place of a pixel in meters: to the right of the axis, and the height. */
export const toMeters = (v, [x, y]) => [v.side * (x - v.axis) / v.scale, v.height - (y - v.row) / v.scale]
const toPixels = (v, u, y) => [v.axis + v.side * u * v.scale, v.row + (v.height - y) * v.scale]

/** Where each landmark is seen: the view, right of the axis, the height, the real angle and the side. */
function learn(views) {
  const points = {}
  for (const v of views) for (const [n, p] of v.marks) { const [name, side] = sideOf(n); (points[name] ??= []).push([v.angle, ...toMeters(v, p), v.from ?? v.angle, side]) }
  return points
}

/** The place of each landmark. The front and the side decide, and the other views only fill what these do not show. `differ` is the largest distance to a mark, in meters. */
export function solve(points) {
  const from = (seen) => {
    let [a, b, c, p, q] = [0, 0, 0, 0, 0]
    for (const [, u, , angle, side] of seen) { const s = -Math.sin(radians(angle)), k = side * Math.cos(radians(angle)); a += k * k; b += k * s; c += s * s; p += k * u; q += s * u }
    const d = a * c - b * b
    if (d > 0.05) return { x: (p * c - q * b) / d, z: (q * a - p * b) / d }
    // One direction only: it tells x or z, and from a diagonal view none of them.
    return Math.abs(b) > 0.05 ? {} : a > 0.5 ? { x: p / a } : c > 0.5 ? { z: q / c } : {}
  }
  return Object.fromEntries(Object.entries(points).map(([name, seen]) => {
    const main = seen.filter((s) => s[0] % 90 === 0), first = from(main), at = { ...(first.x !== undefined && first.z !== undefined ? first : { ...from(seen), ...first }), y: mean((main.length ? main : seen).map((s) => s[2])) }
    const whole = at.x !== undefined && at.z !== undefined
    at.differ = Math.max(...seen.map(([, u, y, angle, side]) => Math.max(Math.abs(y - at.y), whole ? Math.abs(u - across(at, angle, side)) : 0)))
    return [name, at]
  }))
}

/** The part of the world in each picture, with squares of a round size: `band` meters. `reach` is left and right of the axis. */
export function frameOf(reach, low, high, pixels = 900) {
  const band = BANDS.findLast((b) => (high - low) / b > 9) ?? BANDS[0], edge = (high - low) * 0.03
  const f = { band, left: -reach - edge, top: high + edge, step: (high - low + edge * 2) / pixels, h: pixels }
  f.w = Math.round((reach + edge) * 2 / f.step)
  f.col = Math.floor(f.left / band); f.row = Math.ceil(f.top / band)
  return f
}
/** The name of the square at a place: C4 is the third column from the left and the fourth row from above. It is the same place in all views from this side. */
export const square = (f, u, y) => letter(Math.floor(u / f.band) - f.col) + (f.row - Math.floor(y / f.band))
const letter = (n) => n < 26 ? String.fromCharCode(65 + n) : letter(Math.floor(n / 26) - 1) + letter(n % 26)

/** The outline of a view in the pixels of the frame. */
export function onFrame(v, f) {
  const out = new Uint8Array(f.w * f.h)
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
    const [x, y] = toPixels(v, f.left + (i + 0.5) * f.step, f.top - (j + 0.5) * f.step).map(Math.floor)
    if (x >= v.left && x < v.right && y >= 0 && y < v.h) out[j * f.w + i] = v.mask[y * v.w + x]
  }
  return out
}

/** How much two outlines differ between two heights, as a part of the first one, and the squares with the largest differences. */
export function differ(want, have, f, low, high) {
  let [area, wrong] = [0, 0]
  const much = new Map(), few = new Map(), full = (f.band / f.step) ** 2
  for (let j = 0; j < f.h; j++) {
    const y = f.top - (j + 0.5) * f.step
    if (y > high + f.band || y < low) continue
    for (let i = 0; i < f.w; i++) {
      const n = j * f.w + i
      area += want[n]
      if (want[n] === have[n]) continue
      wrong++
      const list = have[n] ? much : few, name = square(f, f.left + (i + 0.5) * f.step, y)
      list.set(name, (list.get(name) ?? 0) + 1)
    }
  }
  const worst = (list) => [...list].filter(([, n]) => n > full * 0.2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => name)
  return { part: area ? wrong / area : 0, much: worst(much), few: worst(few) }
}

/** How far the model must go to the right to fit best, in pixels, and how much the outlines then differ. */
export function shiftOf(want, have, f, low, high) {
  const from = Math.max(0, Math.ceil((f.top - high) / f.step)), to = Math.min(f.h, Math.floor((f.top - low) / f.step)), most = Math.round(f.w / 5)
  const wrong = (s, every) => {
    let [n, area] = [0, 0]
    for (let j = from; j < to; j += every) for (let i = 0; i < f.w; i++) { const w = want[j * f.w + i], x = i - s; area += w; if (w !== (x >= 0 && x < f.w ? have[j * f.w + x] : 0)) n++ }
    return area ? n / area : 0
  }
  const best = (all, every) => all.map((s) => [wrong(s, every), s]).reduce((a, b) => b[0] < a[0] ? b : a)
  const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step)
  const near = best(range(-most, most, 6), 5)[1], [part, shift] = best(range(near - 6, near + 6, 1), 1)
  return { shift, part, now: wrong(0, 1) }
}

/** The first and the last place of an outline at a height, in meters to the right of the axis. */
function edges(mask, f, y) {
  const j = Math.floor((f.top - y) / f.step), row = mask.subarray(j * f.w, (j + 1) * f.w), a = row.indexOf(1), b = row.lastIndexOf(1)
  return a < 0 ? undefined : [f.left + a * f.step, f.left + (b + 1) * f.step]
}

/** The same outline from the other side. */
export function mirror(mask, f) {
  const out = new Uint8Array(mask.length)
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
    const x = Math.floor((-(f.left + (i + 0.5) * f.step) - f.left) / f.step)
    if (x >= 0 && x < f.w) out[j * f.w + i] = mask[j * f.w + x]
  }
  return out
}

/** The text of the report. `have` gives the outline of the model at an angle. */
export function reportOf(placed, f, have) {
  const { views, points, low, high, bottom, top, guessed } = placed, percent = (x) => `${(x * 100).toFixed(1)} %`, lines = []
  const own = new Map(views.map((v) => [v.angle, onFrame(v, f)]))
  for (const [angle, want] of own) {
    const d = differ(want, have(angle), f, bottom, top)
    lines.push(`  ${String(angle).padStart(3)}: outline ${percent(d.part)} different${d.much.length ? `. Too much: ${d.much.join(' ')}` : ''}${d.few.length ? `. Missing: ${d.few.join(' ')}` : ''}`)
  }
  const faults = []
  // A model that stands in a wrong place looks wrong everywhere. Say this first, or an agent repairs a nose that is right.
  for (const [name, plus, minus, more, less] of [['x', 0, 180, 'to its right side', 'to its left side'], ['z', 270, 90, 'back', 'to the front']]) {
    const seen = [plus, minus].filter((a) => own.has(a)).map((a) => [a, shiftOf(own.get(a), have(a), f, bottom, top)])
    if (!seen.length) continue
    const move = mean(seen.map(([a, s]) => (a === plus ? 1 : -1) * s.shift * f.step))
    if (Math.abs(move) > f.band * 0.2 && seen.every(([, s]) => s.part < s.now * 0.8)) faults.push(`The whole model stands ${(Math.abs(move) * 1000).toFixed(0)} mm too far ${move > 0 ? more : less}. Move all of it by ${name} ${move > 0 ? '+' : '-'} ${Math.abs(move).toFixed(3)} first. Then ${seen.map(([a, s]) => `${a} is ${percent(s.part)} different`).join(', and ')}.`)
  }
  faults.push(...guessed.map((name) => `${name} has no mark for "${low}", so it gets the scale of the other pictures. That is right only if the tool drew them at the same size.`))
  for (const v of views) {
    if (v.turned) lines.push(`  ${v.angle} is really drawn from about ${v.from} degrees (${v.range.join(' to ')}). The model is turned to the same angle.`)
    if (v.range && v.range[1] - v.range[0] > 15) faults.push(`The landmarks of ${v.angle} do not decide its angle: it can be ${v.range.join(' to ')} degrees. Mark more of them, far from each other: the nose, an eye, both ears. Or give "from".`)
    if (v.alone) faults.push(`${v.angle} has only one landmark that the front and the side also have, so nothing checks its angle. Mark one more, or do not repair the model for it.`)
    if (v.loose) faults.push(`${v.angle} has no landmark that the front and the side also have. Its angle and its middle are a guess, so do not use its numbers.`)
  }
  const from = (angle) => views.find((v) => v.angle === angle).from
  for (const [angle, a] of own) {
    const b = own.get(angle + 180)
    if (!b || Math.abs(from(angle + 180) - from(angle) - 180) > 1) continue
    const right = differ(a, mirror(b, f), f, bottom, top).part, wrong = differ(a, b, f, bottom, top).part
    if (wrong < right * 0.7 && right > 0.05) faults.push(`${angle + 180} looks the same way as ${angle}. Its nose must point to the other side: set "flip": true for ${angle + 180}, or make that picture again.`)
    else lines.push(`  ${angle} and ${angle + 180} of the concept: ${percent(right)} different from each other. No model can be nearer than about half of it.`)
  }
  const flat = [[0, 1], [180, -1]].find(([a]) => own.has(a)), side = [[270, 1], [90, -1]].find(([a]) => own.has(a)), size = (x) => x.toFixed(3).padStart(6)
  lines.push(`  The outline of the concept in meters, and of the model in brackets:`)
  for (let n = Math.floor(Math.min(top, f.top) / f.band); (n + 0.5) * f.band > Math.max(bottom, f.top - f.h * f.step); n--) {
    const y = (n + 0.5) * f.band, cells = [['x', flat], ['z', side]].filter(([, a]) => a).map(([name, [angle, k]]) => {
      const [a, b] = [own.get(angle), have(angle)].map((m) => edges(m, f, y)?.map((u) => u * k).sort((p, q) => p - q))
      return a ? `${name} ${[0, 1].map((i) => `${size(a[i])} (${b ? size(b[i]) : 'none'})`).join(' to ')}` : ''
    })
    if (cells.some(Boolean) && y < top) lines.push(`    row ${String(f.row - n).padStart(2)}  y ${size(y)}   ${cells.join('   ')}`)
  }
  const mm = (x) => x === undefined ? '   ?  ' : x.toFixed(3).padStart(6)
  const solved = Object.entries(solve(points))
  if (solved.length) lines.push(`  Landmarks of the concept in meters (x is the left side of the figure, z is the front):`)
  for (const [name, p] of solved) {
    lines.push(`    ${name.padEnd(12)} x ${mm(p.x)}  y ${mm(p.y)}  z ${mm(p.z)}   ${points[name].map(([a, u, y]) => `${square(f, u, y)} in ${a}`).join(', ')}`)
    if (p.differ > f.band * 0.4) faults.push(`The views differ by ${(p.differ * 1000).toFixed(0)} mm for "${name}". Look at its marks. If they are right, the front and the side decide.`)
  }
  return [...lines, ...faults.map((x) => `  ! ${x}`), `  The numbers are for the outline ${f.top < top || f.top - f.h * f.step > bottom ? 'in this part' : `from ${low} to ${high}`}. They say nothing about the eyes, the mouth and the forms inside it: look at the pictures.`]
}

// From here on it needs the page.

const load = async (url) => { const i = new Image(); i.src = url; await i.decode(); return i }
const board = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })] }
const pixelsOf = (image) => { const [c, g] = board(image.width, image.height); g.drawImage(image, 0, 0); return g.getImageData(0, 0, c.width, c.height) }
const BAR = 26, WANT = '#ff5a1f', PLAIN = '#d9d9d9'

/** The lines, their names, and the heights of the lines in meters. The axis and the two marks are strong. */
function grid(g, f, x, y, strong) {
  const line = (a, b, c, d, color, wide) => { g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.moveTo(x + a, y + b); g.lineTo(x + c, y + d); g.stroke() }
  g.fillStyle = '#17181a'; g.fillRect(x, y - BAR, f.w, BAR)
  g.font = '600 15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  for (let n = f.col; n * f.band < f.left + f.w * f.step; n++) {
    const at = (n * f.band - f.left) / f.step, half = f.band / f.step / 2
    if (at > 0) { line(at, 0, at, f.h, '#fff8', 1); line(at + 1, 0, at + 1, f.h, '#0005', 1) }
    if (n === 0) line(at, 0, at, f.h, '#2fd4ff', 2)
    if (at + half > 8 && at + half < f.w - 8) { g.fillStyle = '#fff'; g.fillText(letter(n - f.col), x + at + half, y - BAR / 2) }
  }
  for (let n = f.row; n * f.band > f.top - f.h * f.step; n--) {
    const at = (f.top - n * f.band) / f.step, half = f.band / f.step / 2
    if (at > 0) { line(0, at, f.w, at, '#fff8', 1); line(0, at + 1, f.w, at + 1, '#0005', 1) }
    if (at + half > 8 && at + half < f.h - 8) { g.lineWidth = 3; g.strokeStyle = '#000a'; g.strokeText(f.row - n + 1, x + 13, y + at + half); g.fillStyle = '#fff'; g.fillText(f.row - n + 1, x + 13, y + at + half) }
  }
  for (const h of strong) line(0, (f.top - h) / f.step, f.w, (f.top - h) / f.step, '#2fd4ff', 2)
}

/** The edge of an outline. */
function trace(g, mask, f, x, y) {
  const image = g.getImageData(x, y, f.w, f.h)
  for (let j = 1; j < f.h - 1; j++) for (let i = 1; i < f.w - 1; i++) {
    const n = j * f.w + i
    if (mask[n] && !(mask[n - 1] && mask[n + 1] && mask[n - f.w] && mask[n + f.w])) for (const k of [n, n + 1, n + f.w]) image.data.set([255, 90, 31, 255], k * 4)
  }
  g.putImageData(image, x, y)
}

function rings(g, v, f, x, y) {
  for (const [name, p] of v?.marks ?? []) {
    const [u, h] = toMeters(v, p), at = [x + (u - f.left) / f.step, y + (f.top - h) / f.step]
    g.strokeStyle = WANT; g.lineWidth = 2; g.beginPath(); g.arc(...at, 7, 0, 7); g.stroke()
    g.font = '600 13px sans-serif'; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = '#000a'; g.strokeText(name, at[0] + 10, at[1]); g.fillStyle = '#fff'; g.fillText(name, at[0] + 10, at[1])
  }
}

/** A picture of the concept with a ruler in pixels, to read the places for `marks.json`. */
export async function rulers(refs) {
  return Promise.all(refs.map(async ({ name, url }) => {
    const image = await load(url), k = Math.max(1, Math.round(1600 / image.width)), [c, g] = board(image.width * k, image.height * k)
    g.drawImage(image, 0, 0, c.width, c.height)
    g.font = '600 14px sans-serif'
    const say = (n, x, y) => { g.lineWidth = 3; g.strokeStyle = '#000b'; g.strokeText(n, x, y); g.fillStyle = '#fff'; g.fillText(n, x, y) }
    for (let n = 0; n < Math.max(image.width, image.height); n += 10) {
      g.fillStyle = n % 50 ? '#0002' : '#000a'
      g.fillRect(n * k, 0, 1, c.height); g.fillRect(0, n * k, c.width, 1)
      if (n % 50 === 0) for (let m = 0; m < Math.max(image.width, image.height); m += 300) { say(n, n * k + 2, m * k + 13); say(n, m * k + 2, n * k - 3) }
    }
    return { name: name.replace(/\.\w+$/, '-marks'), url: c.toDataURL('image/png') }
  }))
}

/**
 * Takes the eight views. `refs` are the pictures of the concept: `{ name, url }`. `box` is the box of the model. `part` is two heights: only this part, larger.
 * `shoot(angle, middle, half)` gives the picture of the model and its outline picture: squares with `half` meters on each side of the middle.
 */
export async function turn({ refs, marks, part, box: [low, high], shoot }) {
  const sheets = []
  for (const r of refs) { const p = pixelsOf(await load(r.url)); sheets.push({ name: r.name, angles: anglesOf(r.name), image: await load(r.url), mask: figure(p), w: p.width, h: p.height }) }
  const placed = sheets.length ? place(sheets, marks) : undefined, views = placed?.views ?? []
  let [reach, from, to] = [Math.hypot(...[0, 2].map((k) => Math.max(Math.abs(low[k]), Math.abs(high[k])))), low[1], high[1]]
  if (placed) {
    // The window comes from the concept: pictures of a head give a head.
    const ends = views.map((v) => { let last = 0; for (let y = 0; y < v.h; y++) for (let x = v.left; x < v.right; x++) if (v.mask[y * v.w + x]) last = y + 1; return toMeters(v, [0, last])[1] })
    from = Math.min(...ends); to = Math.max(placed.top, ...views.map((v) => toMeters(v, [0, v.row])[1]))
    if (part) [from, to] = part
    const wide = views.map((v) => part ? boxOf(v, ...[to, from].map((y) => v.row + (v.height - y) * v.scale)) : [v.left, v.right])
    reach = Math.max(...views.flatMap((v, i) => wide[i].map((x) => Math.abs(toMeters(v, [x, 0])[0]))))
    if (!Number.isFinite(reach)) throw Error(`the concept has nothing between ${from} and ${to} meters`)
  }
  const f = frameOf(reach, from, to), half = Math.max(f.w, f.h) * f.step / 2, center = f.top - f.h * f.step / 2
  const files = [], outlines = new Map(), pairs = placed ? 2 : 1, wide = f.w * pairs + (pairs - 1) * 6, tall = f.h + BAR * 2
  for (const angle of placed ? views.map((v) => v.angle) : ANGLES) {
    const v = views.find((v) => v.angle === angle)
    const [picture, flat] = await Promise.all((await shoot(((v?.from ?? angle) + 360) % 360, center, half)).map(load)), k = picture.width / (half * 2)
    const cut = (image) => { const [, g] = board(f.w, f.h); g.drawImage(image, (half + f.left) * k, (half - f.h * f.step / 2) * k, f.w * f.step * k, f.h * f.step * k, 0, 0, f.w, f.h); return g }
    outlines.set(angle, figure(cut(flat).getImageData(0, 0, f.w, f.h)))
    const [c, g] = board(wide, tall), x = (pairs - 1) * (f.w + 6), y = BAR * 2
    g.fillStyle = '#17181a'; g.fillRect(0, 0, wide, tall)
    g.drawImage(cut(picture).canvas, x, y)
    if (v) {
      g.fillStyle = PLAIN; g.fillRect(0, y, f.w, f.h)
      g.save(); g.beginPath(); g.rect(0, y, f.w, f.h); g.clip()
      g.translate(-f.left / f.step, y + (f.top - v.height) / f.step); g.scale(v.side / (v.scale * f.step), 1 / (v.scale * f.step)); g.translate(-v.axis, -v.row)
      g.imageSmoothingQuality = 'high'
      g.drawImage(v.image, v.left, 0, v.right - v.left, v.h, v.left, 0, v.right - v.left, v.h)
      g.restore()
      files.push({ name: `${angle}-plain`, url: c.toDataURL('image/png') }) // No lines: to look at the eyes and the forms.
      trace(g, onFrame(v, f), f, x, y)
      grid(g, f, 0, y, [placed.top, placed.bottom]); rings(g, v, f, 0, y)
    }
    grid(g, f, x, y, placed ? [placed.top, placed.bottom] : []); rings(g, v, f, x, y)
    g.fillStyle = '#fff'; g.font = '600 16px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'
    if (v) g.fillText(`${angle}  concept${v.from === angle ? '' : `, drawn from ${v.from}`}`, 8, BAR / 2)
    g.fillText(placed ? `model` : `${angle}`, x + 8, BAR / 2)
    g.textAlign = 'right'; g.fillText(`1 square = ${+(f.band * 100).toPrecision(2)} cm`, wide - 8, BAR / 2)
    files.push({ name: String(angle), url: c.toDataURL('image/png'), canvas: c })
  }
  const small = Math.min(1, 2400 / (wide * 4)), sides = files.filter((x) => x.canvas), rows = Math.ceil(sides.length / 4), [all, g] = board(Math.round(wide * small) * Math.min(4, sides.length), Math.round(tall * small) * rows)
  g.imageSmoothingQuality = 'high'
  sides.forEach(({ canvas }, i) => g.drawImage(canvas, i % 4 * Math.round(wide * small), Math.floor(i / 4) * Math.round(tall * small), Math.round(wide * small), Math.round(tall * small)))
  return { files: [{ name: 'all', url: all.toDataURL('image/png') }, ...files.map(({ name, url }) => ({ name, url }))], lines: placed ? reportOf(placed, f, (a) => outlines.get(a)) : [] }
}
