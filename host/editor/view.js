// The hands in the picture: select, move, turn, size, place, and the camera. It draws the lines and the handles as SVG over the canvas.
import { add, alongLine, around, AXES, below, columns, corners, degrees, dot, ground, hitLand, hitPlane, inside, length, mul, sub, toLine, unit } from './space.js'
import { short, value, word } from './text.js'

const STEP = 0.25 // Meters of the snap.
const ANGLE = 15
const REACH = 86 // The length of a handle in pixels.
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
const COLOR = ['x', 'y', 'z']
const round = (x, step) => Math.round(x / step) * step
const number = (x) => short(x).replace('-', '−')

export function createView(ed, root) {
  const el = document.createElement('div')
  el.className = 'view'
  el.innerHTML = '<svg></svg><div class="tag" hidden></div>'
  root.append(el)
  const [svg, tag] = el.children
  const camera = ed.camera
  const fingers = new Map() // Each pointer that is down: its last place.
  const keys = new Set()
  let act = null // What the hand does now: `{ move(x, y, e), end(x, y, e), cancel() }`.
  let hover // The thing below the mouse.
  let last // The place and the thing of the last click: a second click there takes the thing behind it.

  const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const snaps = (e) => ed.snap !== (e.ctrlKey || e.metaKey)
  const say = (x, y, text) => { tag.hidden = !text; tag.textContent = text ?? ''; tag.style.translate = `${Math.min(x + 18, camera.width - 120)}px ${Math.max(8, y - 34)}px` }
  const kindOf = (t) => ed.kinds.get(t.kind)

  // Paths: the corners of a thing in the world.
  const pathFields = (t) => kindOf(t).fields.filter((f) => f.sort === 'Path')
  const toWorld = (t, [x, y]) => {
    if (ed.flat) return [t.at[0] + x, t.at[1] + y, 0]
    const [a, b] = [t.at[0] + x, t.at[2] + y]
    return [a, t.land ? ed.kinds.ground(a, b) : t.at[1], b]
  }
  const pathOf = (t) => pathFields(t).map((f) => value(t, f).map((p) => toWorld(t, p)))
  const isClosed = (points) => ed.flat && points.length > 2

  /** A thing that is too far away to see has a dot in the picture: `{ id, x, y }`. */
  function dots() {
    if (ed.flat) return []
    const out = []
    for (const t of ed.level.things()) {
      const box = ed.box(t), p = camera.project(box.middle)
      if (!p || p[0] < 0 || p[1] < 0 || p[0] > camera.width || p[1] > camera.height) continue
      if (Math.max(...box.half) / camera.unit(p[2]) < 9) out.push({ id: t.id, x: p[0], y: p[1], far: p[2] })
    }
    return out
  }

  /** The things below a pixel, the nearest first. An outline counts with all of its inside. */
  function under(x, y) {
    const hits = below(camera, ed.level.things().filter((t) => !ed.outline(t)).map(ed.box), x, y)
    for (const t of ed.level.things()) {
      if (hits.some((h) => h.id === t.id)) continue
      for (const path of pathOf(t)) {
        const line = path.map(camera.project)
        if (line.length < 2 || line.includes(null)) continue
        const near = line.some((p, i) => i && toLine([x, y], line[i - 1], p) < 7)
        if (near || isClosed(path) && inside([x, y], line)) hits.push({ id: t.id, far: near ? 0 : camera.far, point: hitPlane(camera.eye(), camera.ray(x, y), t.at, ed.flat ? AXES[2] : AXES[1]) ?? t.at, normal: AXES[2] })
      }
    }
    for (const d of dots()) if (Math.hypot(d.x - x, d.y - y) < 9 && !hits.some((h) => h.id === d.id)) hits.unshift({ id: d.id, far: d.far, point: ed.level.get(d.id).at, normal: AXES[1] })
    // In 2D the smaller thing is in front: a lamp before the rock behind it.
    if (ed.flat) { const size = new Map(ed.boxes().map((b) => [b.id, b.half[0] * b.half[1]])); hits.sort((a, b) => size.get(a.id) - size.get(b.id)) }
    return hits
  }

  /** What is below a place: the top of a thing, or the land. */
  function rest(p, boxes) {
    const low = ground(boxes, p), high = ed.kinds.ground(p[0], p[2])
    return low !== null && low > high ? { at: [p[0], low, p[2]], land: false } : { at: [p[0], high, p[2]], land: ed.hilly }
  }

  /** Where a player starts for a thing: on a wide and low thing, or beside another one on the side of the camera. `skip`: ids that hold no player. */
  function beside(t, skip) {
    if (ed.flat || skip.includes(t.id)) return t.at
    const boxes = ed.boxes(skip)
    const b = ed.box(t), size = Math.hypot(b.half[0], b.half[2])
    const wide = Math.min(b.half[0], b.half[2]), top = wide >= 1 && add(b.middle, [0, b.half[1], 0])
    if (top && wide >= b.half[1] * 2) return top
    const [x, , z] = sub(camera.eye(), b.middle), front = Math.atan2(x, z)
    const places = [0, 1, -1, 2, -2, 3, -3, 4].map((n) => front + n * Math.PI / 4)
      .map((way) => add(b.middle, [Math.sin(way) * (size + 1), b.half[1], Math.cos(way) * (size + 1)]))
      .map((p) => ({ at: rest(p, boxes).at, held: ed.hilly || ground(boxes, p) !== null }))
    const near = places.filter((p) => Math.abs(p.at[1] - t.at[1]) < 1)
    // No floor near: the thing stands on what only the game knows, for example a pier.
    return near.find((p) => p.held)?.at || top || near[0]?.at || [places[0].at[0], t.at[1], places[0].at[2]]
  }

  /** The place in the world below a pixel for a thing that comes there: on a thing, on the land, or on a plane. */
  function surface(x, y, skip, snap) {
    const from = camera.eye(), way = camera.ray(x, y)
    const grid = (p) => (snap ? [round(p[0], STEP), ed.flat ? round(p[1], STEP) : p[1], ed.flat ? 0 : round(p[2], STEP)] : p)
    if (ed.flat) return { at: grid(hitPlane(from, way, [0, 0, 0], AXES[2])), land: false }
    const boxes = ed.boxes(skip), thing = below(camera, boxes, x, y)[0]
    const land = hitLand(from, way, ed.heights)
    const far = land ? length(sub(land, from)) : Infinity
    if (thing && thing.far < far) {
      const flat = thing.normal[1] > 0.5
      const p = grid(flat ? thing.point : add(thing.point, mul(thing.normal, 0.3)))
      if (flat) return { at: [p[0], thing.point[1], p[2]], land: false }
      // Beside a thing: on what is below that place.
      return rest([p[0], thing.point[1], p[2]], boxes)
    }
    if (land && far < Math.max(200, camera.far * 6)) { const p = grid(land); return { at: [p[0], ed.kinds.ground(p[0], p[2]), p[2]], land: ed.hilly } }
    return { at: grid(add(from, mul(way, camera.far))), land: false }
  }

  // The camera.
  const orbit = () => ({ move: (x, y, e, dx, dy) => { if (ed.flat) camera.pan(dx, dy); else camera.orbit(dx, dy); el.dataset.hand = ed.flat ? 'pan' : 'orbit' } })
  const pan = () => ({ move: (x, y, e, dx, dy) => { camera.pan(dx, dy); el.dataset.hand = 'pan' } })
  const head = () => ({ look: true, move: (x, y, e, dx, dy) => { if (ed.flat) camera.pan(dx, dy); else camera.look(dx, dy); el.dataset.hand = 'look' } })

  /** Moves the camera with the keys while the right button is down. */
  function fly(seconds) {
    if (!act?.look || !keys.size) return
    const way = [0, 0, 0]
    const go = (code, v) => { if (keys.has(code)) for (let i = 0; i < 3; i++) way[i] += v[i] }
    const ahead = ed.flat ? camera.up() : camera.ahead()
    go('KeyW', ahead); go('KeyS', mul(ahead, -1)); go('KeyD', camera.right()); go('KeyA', mul(camera.right(), -1))
    if (!ed.flat) { go('KeyE', AXES[1]); go('KeyQ', mul(AXES[1], -1)) }
    const speed = Math.max(3, camera.far * 0.8) * (keys.has('ShiftLeft') ? 3 : 1)
    camera.target = add(camera.target, mul(unit(way), speed * seconds))
    ed.touch()
  }

  /** A step of the history that follows the hand. `change(x, y, e)` sets the things from their state at the start. */
  function edit(change) {
    ed.level.begin()
    return { edits: true, move: (x, y, e) => { change(x, y, e); ed.touch() }, end: () => { ed.level.end(); say(0, 0, null) }, cancel: () => { ed.level.cancel(); say(0, 0, null) } }
  }

  const firstOf = (e) => {
    if (e.altKey) { ed.level.begin(); ed.level.pick(ed.level.copy(ed.level.picked())) }
    return ed.level.picked().map(ed.level.get)
  }

  /** Slides things with the hand. `lead` is the one that goes to the grid. */
  function drag(x, y, e, id) {
    const old = firstOf(e)
    const lead = old.find((t) => t.id === id) ?? old[0]
    const from = camera.eye()
    const normal = ed.flat ? AXES[2] : AXES[1]
    const hit = below(camera, [ed.box(lead)], x, y)[0]?.point ?? hitPlane(from, camera.ray(x, y), lead.at, normal) ?? lead.at
    const grab = sub(hit, lead.at)
    return edit((x, y, e) => {
      const way = camera.ray(x, y)
      const point = lead.land ? hitLand(camera.eye(), way, ed.heights) : hitPlane(camera.eye(), way, hit, normal)
      if (!point || length(sub(point, camera.eye())) > camera.far * 8) return
      const to = sub(point, lead.land ? [grab[0], 0, grab[2]] : grab)
      if (snaps(e)) for (const i of ed.flat ? [0, 1] : [0, 2]) to[i] = round(to[i], STEP)
      const by = sub(to, lead.at)
      if (!ed.flat) by[1] = 0
      for (const t of old) ed.level.set(t.id, { at: add(t.at, by) })
      say(x, y, ed.flat ? `${number(to[0])}, ${number(to[1])}` : `${number(to[0])}, ${number(to[2])}`)
    })
  }

  /** The place that the handles are at, and the axes of them. */
  function pivot() {
    const list = ed.level.picked().map(ed.level.get)
    if (!list.length) return null
    const middle = mul(list.reduce((sum, t) => add(sum, t.at), [0, 0, 0]), 1 / list.length)
    return { list, at: list.length === 1 ? list[0].at : middle }
  }

  function slide(x, y, e, axis) {
    const old = firstOf(e), { at: base } = pivot(), way = AXES[axis]
    const start = alongLine(camera.eye(), camera.ray(x, y), base, way)
    return edit((x, y, e) => {
      let by = alongLine(camera.eye(), camera.ray(x, y), base, way) - start
      if (Math.abs(by) > camera.far * 8) return
      if (snaps(e)) by = round(base[axis] + by, STEP) - base[axis]
      for (const t of old) ed.level.set(t.id, axis === 1 && !ed.flat ? { at: add(t.at, mul(way, by)), land: false } : { at: add(t.at, mul(way, by)) })
      say(x, y, `${COLOR[axis]} ${number(base[axis] + by)}`)
    })
  }

  function turn(x, y, e, axis) {
    const old = firstOf(e), { at: base } = pivot(), way = AXES[axis]
    const angle = (x, y) => {
      const p = hitPlane(camera.eye(), camera.ray(x, y), base, way)
      const side = AXES[(axis + 1) % 3], up = AXES[(axis + 2) % 3]
      if (p && Math.abs(dot(camera.ray(x, y), way)) > 0.08) { const d = sub(p, base); return Math.atan2(dot(d, up), dot(d, side)) }
      const [cx] = camera.project(base) ?? [x]
      return (x - cx) * 0.01 // The ring is a line from here: the way of the hand counts.
    }
    let before = angle(x, y), sum = 0
    return edit((x, y, e) => {
      const now = angle(x, y)
      sum += Math.atan2(Math.sin(now - before), Math.cos(now - before))
      before = now
      let by = sum / Math.PI * 180
      const own = old.length === 1 && (ed.flat || axis === 1 && !old[0].turn[0] && !old[0].turn[2]) ? old[0].turn[axis] : 0
      if (snaps(e)) by = round(own + by, ANGLE) - own
      for (const t of old) {
        const m = columns(t.turn).map((c) => around(c, way, by / 180 * Math.PI))
        ed.level.set(t.id, { turn: degrees(m).map((d) => (d > -180 ? d : d + 360)), at: old.length > 1 ? add(base, around(sub(t.at, base), way, by / 180 * Math.PI)) : t.at })
      }
      say(x, y, `${number(own ? own + by : by)}°`)
    })
  }

  /** Pulls one side of the box. The other side stays, or with Alt both go. `side` is 1 or -1. */
  function pull(x, y, e, axis, side) {
    const t = ed.level.get(ed.level.picked()[0]), kind = kindOf(t), box = ed.box(t), way = mul(box.m[axis], side)
    const size = [kind.width, kind.height, kind.depth][axis] || 1
    const face = add(box.middle, mul(way, box.half[axis]))
    const start = alongLine(camera.eye(), camera.ray(x, y), face, way)
    const long = size * t.scale[axis]
    return edit((x, y, e) => {
      const both = e.altKey ? 2 : 1
      let now = long + (alongLine(camera.eye(), camera.ray(x, y), face, way) - start) * both
      if (snaps(e)) now = round(now, STEP)
      now = Math.max(snaps(e) ? STEP : 0.05, now)
      if (e.shiftKey) { const k = now / long; ed.level.set(t.id, { scale: t.scale.map((s) => s * k) }) } else {
        const scale = [...t.scale]
        scale[axis] = now / size
        // The place is the middle, or the middle of the bottom. It goes half of the way, all of it for the bottom, or stays for the top.
        const part = both === 2 ? 0 : axis === 1 && !kind.middle ? (side < 0 ? 1 : 0) : 0.5
        const to = add(t.at, mul(way, (now - long) * part))
        ed.level.set(t.id, { scale, at: to, ...(axis === 1 && side < 0 ? { land: false } : {}) })
      }
      const g = ed.level.get(t.id)
      say(x, y, [kind.width, kind.height, kind.depth].slice(0, ed.flat ? 2 : 3).map((w, i) => number(w * g.scale[i])).join(' × ') + ' m')
    })
  }

  /** A corner of a path. `more`: the hand makes a new corner on this side. */
  function corner(x, y, id, name, index, more) {
    const field = ed.level.get(id) && kindOf(ed.level.get(id)).fields.find((f) => f.name === name)
    const step = edit((x, y, e) => {
      const t = ed.level.get(id), points = value(t, field)
      const p = hitPlane(camera.eye(), camera.ray(x, y), t.at, ed.flat ? AXES[2] : AXES[1])
      if (!p) return
      const to = ed.flat ? [p[0], p[1]] : [p[0], p[2]], base = ed.flat ? [t.at[0], t.at[1]] : [t.at[0], t.at[2]]
      points[index] = to.map((v, i) => (snaps(e) ? round(v, STEP) : v) - base[i])
      ed.level.set(id, { values: { [name]: word(field, points) } })
      say(x, y, points[index].map(number).join(', '))
    })
    if (more) {
      const t = ed.level.get(id), points = value(t, field), next = points[(index) % points.length], before = points[index - 1]
      points.splice(index, 0, [(before[0] + next[0]) / 2, (before[1] + next[1]) / 2])
      ed.level.set(id, { values: { [name]: word(field, points) } })
      ed.touch()
    }
    return step
  }
  const dropCorner = ({ id, name, index }) => {
    const t = ed.level.get(Number(id)), field = kindOf(t).fields.find((f) => f.name === name), points = value(t, field)
    if (points.length <= 2) return
    points.splice(Number(index), 1)
    ed.step(() => ed.level.set(t.id, { values: { [name]: word(field, points) } }))
  }

  let corner1 = { time: 0 } // The last corner that a person clicked: two clicks take it away.
  function tapCorner({ id, name, index, more }) {
    const now = performance.now()
    if (more !== '1' && corner1.key === id + name + index && now - corner1.time < 450) dropCorner({ id, name, index })
    corner1 = { key: id + name + index, time: now }
  }

  /** A frame around some things. */
  function many(x, y) {
    const old = ed.level.picked()
    const box = document.createElement('div')
    box.className = 'many'
    el.append(box)
    return {
      move(a, b) {
        const [l, t, r, d] = [Math.min(x, a), Math.min(y, b), Math.max(x, a), Math.max(y, b)]
        Object.assign(box.style, { left: `${l}px`, top: `${t}px`, width: `${r - l}px`, height: `${d - t}px` })
        const got = ed.boxes().filter((o) => { const p = camera.project(o.middle); return p && p[0] > l && p[0] < r && p[1] > t && p[1] < d }).map((o) => o.id)
        ed.pick([...old, ...got])
      },
      end: () => box.remove(),
      cancel: () => { box.remove(); ed.pick(old) },
    }
  }

  // A new thing.
  function place(kind) {
    stop()
    ed.gameCamera && ed.look()
    ed.placing = { kind, id: 0 }
    ed.touch()
  }
  function follow(x, y, e) {
    const p = ed.placing
    if (!p.id) {
      ed.level.begin()
      ed.level.pick([])
      p.id = ed.level.add([{ kind: p.kind }], p.after)[0]
    }
    const thing = ed.level.get(p.id), spot = surface(x, y, [p.id], snaps(e))
    const kind = kindOf(thing)
    if (kind.middle && !ed.flat) Object.assign(spot, { at: add(spot.at, [0, kind.height * thing.scale[1] / 2, 0]), land: false })
    ed.level.set(p.id, spot)
    ed.touch()
  }
  function put(more) {
    if (!ed.placing) return
    const { id, kind } = ed.placing
    ed.placing = null
    if (!id) return
    ed.level.end()
    ed.pick([id])
    ed.told?.('place')
    if (more) { place(kind); ed.placing.after = id }
  }
  /** With a finger there is no place below the pointer: the thing comes to the middle of the picture. */
  function placeHere(kind) {
    place(kind)
    follow(camera.width / 2, camera.height / 2, { ctrlKey: false, metaKey: false })
    put(false)
  }

  /** Ends what the hand does, and takes it back. */
  function stop() {
    act?.cancel?.()
    act = null
    delete el.dataset.hand
    if (ed.placing) { const { id } = ed.placing; ed.placing = null; if (id) { ed.level.cancel() } }
    ed.choosing = null
    say(0, 0, null)
    ed.touch()
  }

  function click(x, y, e) {
    const hits = under(x, y)
    if (ed.choosing) { const choose = ed.choosing; ed.choosing = null; if (hits[0]) choose(hits[0].id); return ed.touch() }
    const picked = ed.level.picked()
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      const id = hits[0]?.id
      if (id) ed.pick(picked.includes(id) ? picked.filter((o) => o !== id) : [...picked, id])
      return
    }
    let next = hits[0]?.id
    if (last && Math.hypot(last.x - x, last.y - y) < 4 && picked.length === 1) { const i = hits.findIndex((h) => h.id === picked[0]); if (i >= 0) next = hits[(i + 1) % hits.length].id }
    last = { x, y }
    ed.pick(next ? [next] : [])
    if (next) ed.told?.('pick')
  }

  function begin(x, y, e) {
    if (e.button === 2) return head()
    if (e.button === 1 || keys.has('Space')) return pan()
    if (ed.placing) return { put: true, move: (x, y, e) => follow(x, y, e), end: (x, y, e) => { follow(x, y, e); put(e.shiftKey) }, cancel() {} }
    // The hand did not move yet: a click, or the start of a pull. A click on a handle goes to the thing behind it.
    const handle = !ed.choosing && e.target.closest?.('[data-do]')?.dataset
    const hits = handle ? [] : under(x, y)
    const own = hits.find((h) => ed.level.picked().includes(h.id))
    // In 2D the hand takes each thing. In 3D a pull on a thing that is not selected turns the camera.
    const on = own ?? (ed.flat && !e.shiftKey ? hits[0] : undefined)
    return {
      wait: true, move() {}, cancel() {}, from: [x, y],
      end: (x, y, e) => (handle?.do === 'corner' ? tapCorner(handle) : click(x, y, e)),
      start: (e) => (handle ? hold(handle, x, y, e) : ed.choosing ? orbit() : on ? (own || ed.pick([on.id]), drag(x, y, e, on.id)) : e.shiftKey ? many(x, y) : orbit()),
    }
  }

  function hold({ do: what, axis, side, id, name, index, more }, x, y, e) {
    if (what === 'slide') return slide(x, y, e, Number(axis))
    if (what === 'turn') return turn(x, y, e, Number(axis))
    if (what === 'pull') return pull(x, y, e, Number(axis), Number(side))
    if (what === 'corner') return corner(x, y, Number(id), name, Number(index), more === '1')
    return drag(x, y, e)
  }

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    document.activeElement?.blur()
    const [x, y] = at(e)
    el.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, [x, y])
    if (fingers.size === 2 && e.pointerType === 'touch') { act?.cancel?.(); act = { two: true, move() {} }; say(0, 0, null); return }
    if (!act) act = begin(x, y, e)
  })
  el.addEventListener('pointermove', (e) => {
    const [x, y] = at(e)
    const old = fingers.get(e.pointerId)
    if (!old) {
      if (ed.placing) return follow(x, y, e)
      const id = under(x, y)[0]?.id
      if (id !== hover) { hover = id; ed.touch() }
      return
    }
    if (act?.two && fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1]
      const middle = (p) => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2], gap = (p) => Math.hypot(p[0] - other[0], p[1] - other[1])
      const [a, b] = [middle(old), middle([x, y])]
      camera.pan(b[0] - a[0], b[1] - a[1])
      camera.zoom(gap(old) / Math.max(1, gap([x, y])), ...b)
      fingers.set(e.pointerId, [x, y])
      return ed.touch()
    }
    if (act?.wait) {
      if (Math.hypot(x - act.from[0], y - act.from[1]) < 4) return
      act = act.start(e)
    }
    act?.move(x, y, e, x - old[0], y - old[1])
    if (act?.edits) el.dataset.hand = 'drag'
    fingers.set(e.pointerId, [x, y])
    if (!act?.edits) ed.touch()
  })
  const up = (e) => {
    if (!fingers.delete(e.pointerId)) return
    if (act?.two && fingers.size) return
    const was = act
    act = null
    delete el.dataset.hand
    if (e.type === 'pointercancel') was?.cancel?.()
    else was?.end?.(...at(e), e)
    if (was?.edits) ed.told?.('move')
    ed.touch()
  }
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  el.addEventListener('pointerleave', () => { hover = undefined; ed.touch() })
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  el.addEventListener('dblclick', () => {
    if (performance.now() - corner1.time < 600) return
    if (ed.level.picked().length) ed.frame()
  })
  el.addEventListener('wheel', (e) => {
    e.preventDefault()
    const [x, y] = at(e)
    // A pinch on a trackpad comes with `ctrlKey`. Two fingers on it give small steps in both directions: they move the picture.
    const wheel = e.deltaMode !== 0 || !e.deltaX && Math.abs(e.deltaY) >= 60
    if (e.ctrlKey || wheel) camera.zoom(Math.exp(Math.max(-80, Math.min(80, e.deltaMode ? e.deltaY * 24 : e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0022)), x, y)
    else camera.pan(-e.deltaX, -e.deltaY)
    ed.touch()
  }, { passive: false })

  // The lines.
  const line = (points, kind) => (points.some((p) => !p) ? '' : `<path class="${kind}" d="M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}"/>`)
  const frameOf = (box, kind) => { const p = corners(box).map(camera.project); return EDGES.map(([a, b]) => line([p[a], p[b]], kind)).join('') }
  const grip = (data, shape) => `<g ${Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(' ')}>${shape}</g>`

  function handles() {
    const p = pivot()
    if (!p || ed.placing || ed.choosing || act?.look) return ''
    const c = camera.project(p.at)
    if (!c) return ''
    const long = camera.unit(c[2]) * REACH
    const axes = ed.flat ? [0, 1] : [0, 1, 2]
    if (ed.tool === 'turn') {
      const eye = unit(sub(camera.eye(), p.at))
      return (ed.flat ? [2] : [0, 2, 1]).map((axis) => {
        const [u, v] = [AXES[(axis + 1) % 3], AXES[(axis + 2) % 3]]
        const ring = Array.from({ length: 65 }, (_, i) => { const a = i / 32 * Math.PI; return add(mul(u, Math.cos(a)), mul(v, Math.sin(a))) })
        const back = ring.map((d) => camera.project(add(p.at, mul(d, long))))
        // The half that is near the eye is bright.
        let front = ''
        for (let i = 1; i < ring.length; i++) if (ed.flat || dot(ring[i], eye) > -0.05 && dot(ring[i - 1], eye) > -0.05) front += line([back[i - 1], back[i]], 'ring')
        return grip({ do: 'turn', axis }, line(back, 'fat') + line(back, 'far') + front)
      }).join('')
    }
    if (ed.tool === 'size') {
      if (p.list.length > 1) return ''
      const box = ed.box(p.list[0])
      return axes.flatMap((axis) => [1, -1].map((side) => {
        const end = camera.project(add(box.middle, mul(box.m[axis], side * box.half[axis])))
        const out = camera.project(add(box.middle, mul(box.m[axis], side * (box.half[axis] + long * 0.28))))
        if (!end || !out) return ''
        return grip({ do: 'pull', axis, side }, `${line([end, out], 'arm')}<circle class="hit" cx="${out[0]}" cy="${out[1]}" r="16"/><rect class="end" x="${out[0] - 6}" y="${out[1] - 6}" width="12" height="12" rx="2.5"/>`)
      })).join('')
    }
    const arms = axes.map((axis) => {
      const end = camera.project(add(p.at, mul(AXES[axis], long)))
      if (!end || Math.hypot(end[0] - c[0], end[1] - c[1]) < 14) return ''
      const angle = Math.atan2(end[1] - c[1], end[0] - c[0]) / Math.PI * 180
      return grip({ do: 'slide', axis }, `${line([c, end], 'fat')}${line([c, end], 'arm')}<path class="end" transform="translate(${end[0]} ${end[1]}) rotate(${angle})" d="M-4-7L12 0L-4 7Z"/>`)
    })
    return `${arms.join('')}${grip({ do: 'free' }, `<circle class="hit" cx="${c[0]}" cy="${c[1]}" r="17"/><circle class="middle" cx="${c[0]}" cy="${c[1]}" r="7"/>`)}`
  }

  const hoverOf = (t) => { const p = ed.outline(t)?.map(camera.project); return p ? (p.includes(null) ? '' : line([...p, p[0]], 'hover')) : frameOf(ed.box(t), 'hover') }

  function pathLines(t, chosen) {
    return pathFields(t).map((f, n) => {
      const world = pathOf(t)[n], p = world.map(camera.project)
      if (p.length < 2 || p.includes(null)) return ''
      const closed = isClosed(world)
      let out = line(closed ? [...p, p[0]] : p, chosen ? 'path' : 'path faint')
      if (!chosen || ed.placing || ed.level.picked().length > 1) return out
      for (let i = 0; i < (closed ? p.length : p.length - 1); i++) {
        const b = p[(i + 1) % p.length], m = [(p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2]
        if (Math.hypot(b[0] - p[i][0], b[1] - p[i][1]) > 44) out += grip({ do: 'corner', id: t.id, name: f.name, index: i + 1, more: 1 }, `<circle class="hit" cx="${m[0]}" cy="${m[1]}" r="12"/><circle class="new" cx="${m[0]}" cy="${m[1]}" r="3.5"/>`)
      }
      return out + p.map((q, index) => grip({ do: 'corner', id: t.id, name: f.name, index }, `<circle class="hit" cx="${q[0]}" cy="${q[1]}" r="14"/><circle class="dot" cx="${q[0]}" cy="${q[1]}" r="5.5"/>`)).join('')
    }).join('')
  }

  /** A line from a thing to each thing that it names. */
  function links(picked) {
    const things = ed.level.things(), out = []
    for (const t of things) for (const f of kindOf(t).fields) {
      if (f.sort !== 'Link' || !t.values[f.name]) continue
      const to = things.find((o) => o.name === t.values[f.name])
      if (!to || !picked.includes(t.id) && !picked.includes(to.id)) continue
      const [a, b] = [camera.project(ed.box(t).middle), camera.project(ed.box(to).middle)]
      if (a && b) out.push(line([a, b], 'link'), `<circle class="goal" cx="${b[0]}" cy="${b[1]}" r="4.5"/>`)
    }
    return out.join('')
  }

  function measure() {
    const { width, height } = el.getBoundingClientRect()
    if (width) Object.assign(camera, { width, height })
    return width > 0
  }

  function draw() {
    if (!measure()) return
    const { width, height } = camera
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    el.dataset.mode = ed.placing ? 'place' : ed.choosing ? 'choose' : ed.tool
    if (ed.mode !== 'edit' || ed.gameCamera) { svg.innerHTML = ''; return }
    const picked = ed.level.picked()
    const all = ed.level.things()
    const target = all.find((t) => t.id === hover)
    const lines = all.filter((t) => pathFields(t).length).map((t) => pathLines(t, picked.includes(t.id))).join('')
    const chosen = all.filter((t) => picked.includes(t.id) || t.id === ed.placing?.id).map((t) => (ed.outline(t) ? '' : frameOf(ed.box(t), 'picked'))).join('')
    const name = target && !act ? camera.project(add(ed.box(target).middle, [0, ed.box(target).half[1], 0])) : null
    const label = name && !picked.includes(target.id) ? `<text x="${name[0]}" y="${name[1] - 12}">${(target.name || target.kind).replace(/[<&]/g, (c) => `&#${c.charCodeAt(0)};`)}</text>` : ''
    svg.innerHTML = lines + dots().map((d) => `<circle class="away" cx="${d.x}" cy="${d.y}" r="4"/>`).join('') + (target && !picked.includes(target.id) && !act ? hoverOf(target) : '') + chosen + links(picked) + handles() + label
  }

  new ResizeObserver(() => ed.touch()).observe(el)
  return {
    el, draw, measure, fly, place, placeHere, stop, pathOf, surface, beside, under, keys,
    /** The right button is down: the letters move the camera. */
    looks: () => !!act?.look,
    busy: () => !!act || !!ed.placing,
    /** The list shows where a thing is. */
    hover: (id) => { hover = id; ed.stale = true },
    follow, put,
  }
}
