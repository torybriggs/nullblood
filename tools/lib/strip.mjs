// The drawing and the numbers of a motion, for tools/motion. Input: the film of `film.mjs`. Output: SVG text.
// All points here are in the view of the body: x ahead of its first direction, y up, z to its right side, 0 at the place of the body.

const RIGHT = '#d9772b', LEFT = '#3f78b5', BODY = '#8d8a83', HELD = '#6b4d9c', FACE = '#c23b4e'
// An animal has `arm`, `fore` and `hand` in front, and `ham`, `cannon` and `boot` behind.
const BODY_PARTS = /^(hips|chest|neck|head|nose|arm|fore|hand|thigh|shin|boot|ham|cannon|tail|ear|antler)(\.[lr])?$/
export const isHeld = name => !BODY_PARTS.test(name)
/** A foot stands when it is less than 2 cm above the floor. */
const DOWN = 0.02
const sub = (a, b) => a.map((x, i) => x - b[i])
const len = a => Math.hypot(...a)
const r1 = x => +x.toFixed(1)

/** Turns the film to the view: the first frame looks to the right. */
export function toView(film) {
  const f0 = film.frames[0].front, n = Math.hypot(f0[0], f0[2]) || 1, c = f0[0] / n, s = f0[2] / n
  const flat = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
  const start = flat(film.frames[0].at)
  const frames = film.frames.map(f => {
    const at = flat(f.at), base = [at[0], 0, at[2]], go = p => sub(flat(p), base)
    const each = (o, fn) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fn(v)]))
    return {
      at: [at[0] - start[0], at[1], at[2] - start[2]], front: flat(f.front),
      bones: each(f.bones, b => [go(b[0]), go(b[1]), b[2], b[3]]), feet: each(f.feet, p => p.map(go)),
      sheets: each(f.sheets, h => ({ across: h.across, points: h.points.map(go) })),
    }
  })
  return { ...film, frames, flat: film.frames.every(f => Object.values(f.bones).every(b => b[0][2] === 0 && b[1][2] === 0)) }
}

/** The length of one round of a cycle in ticks (with parts), from the least difference of two poses. */
export function period(frames) {
  const points = f => Object.entries(f.bones).filter(([n]) => !isHeld(n)).flatMap(([, b]) => b[1])
  const p = frames.map(points), most = Math.floor(frames.length * 0.66)
  const cost = lag => { let s = 0; for (let i = 0; i + lag < p.length; i++) s += len(sub(p[i], p[i + lag])); return s / (p.length - lag) }
  const costs = Array.from({ length: most + 1 }, (_, lag) => lag < 8 ? Infinity : cost(lag))
  const low = Math.min(...costs), high = Math.max(...costs.filter(Number.isFinite))
  // The first valley that is nearly as deep as the deepest one: not two rounds.
  const k = costs.findIndex((c, i) => i > 8 && i < most && c <= costs[i - 1] && c <= costs[i + 1] && c < low + (high - low) * 0.12)
  if (k < 0) return null
  const [a, b, c] = [costs[k - 1], costs[k], costs[k + 1]], d = a - 2 * b + c
  return k + (d > 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0)
}

/** The first tick in which the left foot comes to the ground, so that two strips of one cycle start at the same moment. */
export function landing(frames, round) {
  const down = f => f.feet['foot.l']?.some(p => p[1] < DOWN)
  const t = frames.findIndex((f, i) => i > 0 && down(f) && !down(frames[i - 1]))
  return t > 0 && t + round < frames.length ? t : 0
}

/** `n` ticks in `ticks`: equal parts, or more of them near `hit`. */
export function choose(n, ticks, hit, cycle) {
  if (hit === undefined) return Array.from({ length: n }, (_, i) => Math.min(ticks - 1, Math.round(i * (cycle ? ticks / n : (ticks - 1) / (n - 1)))))
  const near = Array.from({ length: Math.ceil(n / 2) }, (_, i) => hit + i - Math.floor(n / 4)).filter(t => t >= 0 && t < ticks)
  const set = new Set(near), before = near[0], after = ticks - 1 - near.at(-1), rest = n - near.length
  const first = Math.min(before, Math.max(1, Math.round(rest * before / (before + after))))
  for (let i = 0; i < first; i++) set.add(Math.round(i * before / first))
  for (let i = 1; i <= rest - first; i++) set.add(near.at(-1) + Math.round(i * after / (rest - first)))
  return [...set].sort((a, b) => a - b)
}

const MASS = { hips: 0.25, chest: 0.33, head: 0.08, arm: 0.03, fore: 0.02, thigh: 0.10, shin: 0.05, ham: 0.08, cannon: 0.02 }
/** The centre of the body: each part with its usual share of the weight. */
export function centre(f) {
  const sum = [0, 0, 0]; let all = 0
  for (const [name, [a, b]] of Object.entries(f.bones)) {
    const m = MASS[name.split('.')[0]]
    if (!m) continue
    all += m
    for (let i = 0; i < 3; i++) sum[i] += m * (a[i] + b[i]) / 2
  }
  return all ? sum.map(x => x / all) : null
}

/** The points of a foot that carry: the heel, the toe or both. */
const stands = p => p.filter(q => q[1] < DOWN)

/** The sine of the turn from `u` to `v` around the line `axis`. */
function turnOf(u, v, axis) {
  const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  return cross.reduce((s, x, i) => s + x * axis[i], 0) / (len(u) * len(v) * len(axis) || 1)
}

export function numbers(film) {
  const { frames } = film, ms = t => Math.round(t * 1000 / 60), out = { slips: [], knees: [], jumps: [] }
  const world = (f, p) => [p[0] + f.at[0], p[1], p[2] + f.at[2]]
  for (const foot of Object.keys(frames[0].feet)) {
    let run = null
    // In the tick in which a foot lands or leaves, it still moves: a long contact does not count these two.
    const close = () => {
      if (run && run.moves.length > 3) { run.moves = run.moves.slice(1, -1) }
      if (run && (run.moves.length > 1 || run.moves[0] > 1)) out.slips.push({ ...run, cm: run.moves.reduce((s, x) => s + x, 0) })
      run = null
    }
    for (let t = 1; t < frames.length; t++) {
      const [f, g] = [frames[t - 1], frames[t]], moves = []
      for (const k of [0, 1]) if (f.feet[foot][k][1] < DOWN && g.feet[foot][k][1] < DOWN) {
        const [p, q] = [world(f, f.feet[foot][k]), world(g, g.feet[foot][k])]
        moves.push(Math.hypot(q[0] - p[0], q[2] - p[2]) * 100)
      }
      if (!moves.length) { close(); continue }
      run ??= { foot, from: ms(t - 1), moves: [] }
      run.moves.push(Math.min(...moves)); run.to = ms(t)
    }
    close()
  }
  for (const [up, low, name, hinge] of [['thigh', 'shin', 'knee', true], ['arm', 'fore', frames[0].bones['ham.l'] ? 'knee' : 'elbow', false], ['ham', 'cannon', 'hock', false]]) for (const side of ['l', 'r']) {
    const row = { name: `${name}.${side}`, straight: 0, back: 0, least: 180, most: 0 }
    for (const f of frames) {
      const a = f.bones[`${up}.${side}`], b = f.bones[`${low}.${side}`]
      if (!a || !b) { row.least = NaN; break }
      const u = sub(a[1], a[0]), v = sub(b[1], b[0]), lu = len(u), lv = len(v)
      const angle = Math.acos(Math.max(-1, Math.min(1, u.reduce((s, x, i) => s + x * v[i], 0) / lu / lv))) * 180 / Math.PI
      row.least = Math.min(row.least, angle); row.most = Math.max(row.most, angle)
      if (angle < 4) row.straight++
      // A knee is a hinge around the line between the hips, and it bends to one side only. The line turns with the body, so this is true in a roll too.
      else if (hinge && turnOf(u, v, sub(f.bones['thigh.l'][0], f.bones['thigh.r'][0])) < -0.12) row.back++
    }
    if (!Number.isNaN(row.least)) out.knees.push(row)
  }
  for (const name of Object.keys(frames[0].bones)) {
    let worst = { name, cm: 0, at: 0 }
    for (let t = 1; t + 1 < frames.length; t++) {
      const p = [t - 1, t, t + 1].map(k => world(frames[k], frames[k].bones[name][1])), cm = len(p[0].map((x, i) => x - 2 * p[1][i] + p[2][i])) * 100
      if (cm > worst.cm) worst = { name, cm, at: ms(t) }
    }
    out.jumps.push(worst)
  }
  out.jumps.sort((a, b) => b.cm - a.cm)
  const lowest = frames.map(f => Math.min(...Object.values(f.feet).flat().map(p => p[1]))) // Each foot is a heel and a toe.
  out.floor = { off: lowest.filter(y => y >= DOWN).length, of: frames.length, cm: Math.min(...lowest) * 100 }
  const centres = frames.map(centre)
  if (centres[0]) {
    out.balance = { ahead: 0, behind: 0 }
    frames.forEach((f, t) => {
      // Ahead of the body of this tick: in a turn it is not ahead of the first one.
      const n = Math.hypot(f.front[0], f.front[2]) || 1, along = p => (p[0] * f.front[0] + p[2] * f.front[2]) / n, c = along(centres[t])
      const down = Object.values(f.feet).flatMap(stands).map(along)
      if (!down.length) { out.balance.air = (out.balance.air ?? 0) + 1; return }
      out.balance.ahead = Math.max(out.balance.ahead, (c - Math.max(...down)) * 100)
      out.balance.behind = Math.max(out.balance.behind, (Math.min(...down) - c) * 100)
    })
    out.hips = Math.round((Math.max(...frames.map(f => f.bones.hips?.[0][1] ?? 0)) - Math.min(...frames.map(f => f.bones.hips?.[0][1] ?? 0))) * 100)
  }
  out.tips = (tips(film).length ? tips(film) : ['hand.l', 'hand.r'].filter(n => frames[0].bones[n] && !frames[0].bones['ham.l'])).map(name => ({
    name, speeds: frames.slice(1).map((f, i) => len(sub(world(f, f.bones[name][1]), world(frames[i], frames[i].bones[name][1]))) * 60),
  }))
  const way = sub(frames.at(-1).at, frames[0].at)
  out.speed = Math.hypot(way[0], way[2]) * 60 / (frames.length - 1)
  return out
}

/** A round part: two circles and the lines that touch both. */
function round(a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), [x, y] = a.map(r1)
  if (d <= Math.abs(ra - rb) + 0.05) { const big = ra > rb ? a : b, r = r1(Math.max(ra, rb)); return `M${r1(big[0] - r)} ${r1(big[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z` }
  const s = (ra - rb) / d, c = Math.sqrt(1 - s * s), [ux, uy] = [dx / d, dy / d]
  const at = (p, r, k) => `${r1(p[0] + r * (ux * s - k * uy * c))} ${r1(p[1] + r * (uy * s + k * ux * c))}`
  return `M${at(a, ra, 1)}L${at(b, rb, 1)}A${r1(rb)} ${r1(rb)} 0 ${ra > rb ? 0 : 1} 0 ${at(b, rb, -1)}L${at(a, ra, -1)}A${r1(ra)} ${r1(ra)} 0 ${ra > rb ? 1 : 0} 0 ${at(a, ra, 1)}z`
}

/** What happens where one motion changes to the next. A take marks a button with `press ...` and the first tick of a new act with `to ...`.
 *  A row: the act, the ticks from the button to the act, and the parts that change their speed most in one tick near the change: more than `most` cm. */
export function joins(film, most = 6) {
  const { frames, marks } = film, rows = []
  const world = (t, name) => { const f = frames[t], p = f.bones[name][1]; return [p[0] + f.at[0], p[1], p[2] + f.at[2]] }
  for (const [t, word] of marks) {
    if (!word.startsWith('to ')) continue
    const press = marks.filter(m => m[1].startsWith('press') && m[0] <= t).at(-1), parts = []
    for (const name of Object.keys(frames[0].bones)) {
      let worst = { name, cm: 0, at: 0 }
      for (let i = Math.max(1, t - 1); i < Math.min(frames.length - 1, t + 4); i++) {
        const [a, b, c] = [i - 1, i, i + 1].map(k => world(k, name)), cm = len(a.map((x, k) => x - 2 * b[k] + c[k])) * 100
        if (cm > worst.cm) worst = { name, cm, at: i - t }
      }
      if (worst.cm > most) parts.push(worst)
    }
    rows.push({ at: t, act: word.slice(3), wait: press ? t - press[0] : null, parts: parts.sort((a, b) => b.cm - a.cm) })
  }
  return rows
}

/** The end of each held thing that moves the most: the tip of a staff. */
export const tips = film => Object.keys(film.frames[0].bones).filter(n => isHeld(n) && n !== 'lamp')

/** One figure. `view` 'side' or 'front'. `trail`: the frames before this one, for the paths of the tips. */
export function figure(f, view, k, trail = [], names = []) {
  const flat = p => view === 'side' ? [p[0] * k, -p[1] * k] : [-p[2] * k, -p[1] * k]
  const deep = p => view === 'side' ? p[2] : p[0]
  const things = []
  for (const [name, [a, b, ra, rb]] of Object.entries(f.bones)) {
    const side = name.endsWith('.r') ? RIGHT : name.endsWith('.l') ? LEFT : name === 'nose' ? FACE : isHeld(name) ? HELD : BODY
    things.push({ z: (deep(a) + deep(b)) / 2, svg: `<path d="${round(flat(a), flat(b), ra * k, rb * k)}" fill="${side}" stroke="#24211d" stroke-width="0.9"/>` })
  }
  for (const h of Object.values(f.sheets)) {
    const rows = h.points.length / h.across
    for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < h.across; i++) {
      const q = [j * h.across + i, j * h.across + i + 1, (j + 1) * h.across + i + 1, (j + 1) * h.across + i].map(n => h.points[n])
      things.push({ z: q.reduce((s, p) => s + deep(p), 0) / 4, svg: `<path d="M${q.map(p => flat(p).map(r1).join(' ')).join('L')}z" fill="#4f7a57" fill-opacity="0.38"/>` })
    }
  }
  things.sort((a, b) => a.z - b.z)
  let svg = things.map(t => t.svg).join('')
  for (const n of names) {
    const line = [...trail, f].map(g => { const p = g.bones[n][1]; return flat([p[0] + g.at[0] - f.at[0], p[1], p[2] + g.at[2] - f.at[2]]).map(r1).join(' ') })
    if (line.length > 1) svg += `<path d="M${line.join('L')}" fill="none" stroke="${HELD}" stroke-width="1.6" stroke-opacity="0.65"/>` + line.slice(0, -1).map(p => `<circle cx="${p.split(' ')[0]}" cy="${p.split(' ')[1]}" r="1.8" fill="${HELD}"/>`).join('')
  }
  const c = centre(f)
  if (c) {
    const x = r1(flat(c)[0]), down = Object.values(f.feet).flatMap(stands).map(p => flat(p)[0])
    if (down.length) svg += `<path d="M${r1(Math.min(...down) - 1)} 5H${r1(Math.max(...down) + 1)}" stroke="#24211d" stroke-width="4"/>`
    svg += `<path d="M${x} ${r1(flat(c)[1])}V9" stroke="${FACE}" stroke-width="1.2" stroke-dasharray="3 3"/><path d="M${x} 3l4 8h-8z" fill="${FACE}"/>`
  }
  return svg
}

/** The floor and a grid of half a metre, which stands still in the world. */
export function grid(f, view, k, wide, high, low) {
  const x0 = view === 'side' ? f.at[0] : -f.at[2]
  let svg = ''
  for (let m = Math.ceil((x0 - wide / k / 2) * 2) / 2; m < x0 + wide / k / 2; m += 0.5) svg += `<path d="M${r1((m - x0) * k)} ${low}V${-high}" stroke="${Number.isInteger(m) ? '#c4beb1' : '#dfdace'}"/>`
  for (let y = 0.5; y * k < high; y += 0.5) svg += `<path d="M${-wide / 2} ${r1(-y * k)}H${wide / 2}" stroke="${Number.isInteger(y) ? '#c4beb1' : '#dfdace'}"/>`
  return svg + `<path d="M${-wide / 2} 0H${wide / 2}" stroke="#7d776a" stroke-width="1.5"/>`
}

/** The paths of the hips, the head, the hands and the tips, one dot for each tick: far dots are fast. */
export function arcs(film, view, k) {
  const flat = p => view === 'side' ? [p[0] * k, -p[1] * k] : [-p[2] * k, -p[1] * k]
  const rows = [['hips', 0, '#24211d'], ['head', 1, BODY], ['hand.l', 1, LEFT], ['hand.r', 1, RIGHT], ['boot.l', 1, LEFT], ['boot.r', 1, RIGHT], ...tips(film).map(n => [n, 1, HELD])]
  return rows.filter(([n]) => film.frames[0].bones[n]).map(([n, end, color]) => {
    const p = film.frames.map(f => flat(f.bones[n][end]).map(r1))
    return `<path d="M${p.map(q => q.join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="1.2"/>` + p.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="1.7" fill="${color}"/>`).join('')
  }).join('')
}

/** The least width and height in metres for all frames. A held thing can go out of its cell, but not in a strike. */
export function extent(film) {
  let x = 0.5, z = 0.4, y = 1
  for (const f of film.frames) for (const [n, b] of Object.entries(f.bones)) for (const p of [b[0], b[1]]) {
    const k = isHeld(n) && !film.marks.length ? 0.72 : 1
    x = Math.max(x, (Math.abs(p[0]) + 0.05) * k); z = Math.max(z, (Math.abs(p[2]) + 0.05) * k); y = Math.max(y, p[1] + 0.12)
  }
  return { side: x * 2, front: z * 2, high: y }
}
