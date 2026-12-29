// The space of the editor: vectors, turns, the camera, and what is below the pointer. No browser API.
// A vector is [x, y, z]. A turn is a list of three columns: where the x, y and z axes of the thing point.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const length = (a) => Math.hypot(...a)
export const unit = (a) => { const l = length(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 0, 0] }
export const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const RAD = Math.PI / 180

/** The columns of a turn in degrees, in the order of `turn_of` in `level.blood`: z first, then x, then y. */
export function columns([x, y, z]) {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(x * RAD), Math.cos(x * RAD), Math.sin(y * RAD), Math.cos(y * RAD), Math.sin(z * RAD), Math.cos(z * RAD)]
  return [
    [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz],
    [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz],
    [sy * cx, -sx, cy * cx],
  ]
}

/** The degrees of these columns. */
export function degrees([a, b, c]) {
  const sx = Math.max(-1, Math.min(1, -c[1]))
  const x = Math.asin(sx)
  // Straight up or down, y and z turn around one line: all of it goes to y.
  const [y, z] = Math.abs(sx) > 0.99999 ? [Math.atan2(-a[2], a[0]), 0] : [Math.atan2(c[0], c[2]), Math.atan2(a[1], b[1])]
  return [x, y, z].map((v) => Math.round(v / RAD * 1000) / 1000 || 0)
}

export const apply = (m, v) => [0, 1, 2].map((i) => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2])
/** The other way: into the axes of the thing. */
export const undo = (m, v) => m.map((axis) => dot(axis, v))

/** Turns `v` around a unit axis by an angle in radians. */
export function around(v, axis, angle) {
  const [s, c] = [Math.sin(angle), Math.cos(angle)]
  return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)))
}

/** The box of a thing: its middle, its columns and its half sizes. In a 2D level it has no depth. */
export function boxOf(thing, kind, flat = false) {
  const m = columns(thing.turn)
  const half = [kind.width, kind.height, flat ? 0 : kind.depth].map((size, i) => Math.max(i === 2 && flat ? 0.0001 : 0.02, Math.abs(size * thing.scale[i]) / 2))
  const rise = kind.middle ? 0 : kind.height * thing.scale[1] / 2
  return { middle: add(thing.at, mul(m[1], rise)), m, half }
}

/** The box around the corners of an outline. */
export function boxAround(points) {
  const [low, high] = [Math.min, Math.max].map((f) => [0, 1, 2].map((i) => f(...points.map((p) => p[i]))))
  return { middle: mul(add(low, high), 0.5), m: columns([0, 0, 0]), half: mul(sub(high, low), 0.5) }
}

export const corners = ({ middle, m, half }) =>
  Array.from({ length: 8 }, (_, i) => add(middle, apply(m, half.map((h, axis) => (i >> axis & 1 ? h : -h)))))

/** Where a ray enters a box: `{ far, point, normal }`. A box around the start of the ray does not count. */
export function hitBox(from, way, { middle, m, half }) {
  const o = undo(m, sub(from, middle)), d = undo(m, way)
  let near = -Infinity, end = Infinity, side = 0
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > half[i]) return null; continue }
    const a = (-half[i] - o[i]) / d[i], b = (half[i] - o[i]) / d[i]
    if (Math.min(a, b) > near) { near = Math.min(a, b); side = i }
    end = Math.min(end, Math.max(a, b))
  }
  if (near > end || near <= 0) return null
  return { far: near, point: add(from, mul(way, near)), normal: mul(m[side], d[side] > 0 ? -1 : 1) }
}

/** Where a ray meets a plane, or `null`. */
export function hitPlane(from, way, point, normal) {
  const down = dot(way, normal)
  if (Math.abs(down) < 1e-6) return null
  const far = dot(sub(point, from), normal) / down
  return far > 0 ? add(from, mul(way, far)) : null
}

/** The part along the line `point + axis * t` that is nearest to a ray. */
export function alongLine(from, way, point, axis) {
  const w = sub(from, point), b = dot(way, axis), under = 1 - b * b
  return under < 1e-6 ? 0 : (dot(w, axis) - b * dot(w, way)) / under
}

/**
 * The camera of the editor. It turns around `target`. `yaw` and `pitch` are radians, `far` is the distance.
 * The picture of the game uses the same three values: eye, target and fov.
 */
export function createCamera(flat = false) {
  const c = {
    flat, target: [0, flat ? 0 : 1, 0], yaw: flat ? 0 : 0.5, pitch: flat ? 0 : 0.6, far: 18, fov: 0.8,
    width: 1, height: 1,
    ahead: () => [-Math.sin(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch)],
    right: () => [Math.cos(c.yaw), 0, -Math.sin(c.yaw)],
    up: () => cross(c.right(), c.ahead()),
    eye: () => sub(c.target, mul(c.ahead(), c.far)),
    /** Meters for one CSS pixel at this distance. */
    unit: (far) => 2 * far * Math.tan(c.fov / 2) / c.height,
    orbit(dx, dy) {
      if (flat) return
      c.yaw -= dx * 0.006
      c.pitch = Math.max(-1.5, Math.min(1.55, c.pitch + dy * 0.006))
    },
    /** Moves with the hand: the point below the finger stays below it. */
    pan(dx, dy) {
      const k = c.unit(c.far)
      c.target = add(c.target, add(mul(c.right(), -dx * k), mul(c.up(), dy * k)))
    },
    /** `x`, `y`: the CSS pixel that stays in its place. */
    zoom(by, x = c.width / 2, y = c.height / 2) {
      const old = c.far
      c.far = Math.max(1, Math.min(2000, c.far * by))
      const k = c.unit(old) - c.unit(c.far)
      c.target = add(c.target, add(mul(c.right(), (x - c.width / 2) * k), mul(c.up(), -(y - c.height / 2) * k)))
    },
    /** Turns the head: the eye stays. */
    look(dx, dy) {
      const eye = c.eye()
      c.orbit(dx * 0.6, dy * 0.6)
      c.target = add(eye, mul(c.ahead(), c.far))
    },
    /** Shows all points: the picture is `full` parts of the way to the edge. */
    frame(points, full = 0.86) {
      const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])))
      c.target = mul(add(lo, hi), 0.5)
      c.far = Math.max(1, length(sub(hi, lo)) * 2)
      for (let i = 0; i < 6; i++) {
        const seen = points.map(c.project).filter(Boolean)
        const [l, r, t, b] = [Math.min(...seen.map((p) => p[0])), Math.max(...seen.map((p) => p[0])), Math.min(...seen.map((p) => p[1])), Math.max(...seen.map((p) => p[1]))]
        c.pan(c.width / 2 - (l + r) / 2, c.height / 2 - (t + b) / 2)
        c.far = Math.max(1, c.far * Math.max((r - l) / c.width, (b - t) / c.height) / full)
      }
    },
    /** `[x, y, depth]` in CSS pixels, or `null` behind the eye. */
    project(p) {
      const v = sub(p, c.eye()), depth = dot(v, c.ahead())
      if (depth < 0.05) return null
      const k = 1 / c.unit(depth)
      return [c.width / 2 + dot(v, c.right()) * k, c.height / 2 - dot(v, c.up()) * k, depth]
    },
    /** The unit vector through a CSS pixel. It starts at the eye. */
    ray(x, y) {
      const k = c.unit(1)
      return unit(add(c.ahead(), add(mul(c.right(), (x - c.width / 2) * k), mul(c.up(), (c.height / 2 - y) * k))))
    },
  }
  return c
}

/** Where a ray meets the land: `heights` takes a list of [x, z] and gives a list of heights. Below `reach` meters, or `null`. */
export function hitLand(from, way, heights, reach = 3000) {
  let near = 0, far = 0
  // The steps get longer with the distance. Then two passes make the last step 32 times smaller each.
  let steps = Array.from({ length: 160 }, (_, i) => reach * ((1.06 ** (i + 1) - 1) / (1.06 ** 160 - 1)))
  for (let pass = 0; pass < 3; pass++) {
    const points = steps.map((t) => add(from, mul(way, t)))
    const high = heights(points.map((p) => [p[0], p[2]]))
    const at = points.findIndex((p, i) => p[1] <= high[i])
    if (at < 0) return pass ? add(from, mul(way, far)) : null
    near = at ? steps[at - 1] : near
    far = steps[at]
    steps = Array.from({ length: 32 }, (_, i) => near + (far - near) * (i + 1) / 32)
  }
  return add(from, mul(way, far))
}

/** True if a point is inside an outline, both in two numbers. */
export function inside([x, y], outline) {
  let odd = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[i], [c, d] = outline[j]
    if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) odd = !odd
  }
  return odd
}

/** The distance in pixels from a point to a line between two points. */
export function toLine([x, y], [a, b], [c, d]) {
  const long = (c - a) ** 2 + (d - b) ** 2
  const t = long ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / long)) : 0
  return Math.hypot(x - a - t * (c - a), y - b - t * (d - b))
}

/** All things below a pixel, the nearest one first: `{ id, far, point, normal }`. */
export function below(camera, boxes, x, y) {
  const from = camera.eye(), way = camera.ray(x, y)
  return boxes.map((b) => ({ id: b.id, ...hitBox(from, way, b) })).filter((h) => h.far).sort((a, b) => a.far - b.far)
}

/** The height of the ground below a point: the highest side of a box under it, or `null`. */
export function ground(boxes, [x, y, z], skip) {
  let best = null
  for (const b of boxes) {
    if (skip?.has(b.id)) continue
    const h = hitBox([x, y, z], [0, -1, 0], b)
    if (h && h.normal[1] > 0.3 && (best === null || h.point[1] > best)) best = h.point[1]
  }
  return best
}

/** The same in 2D for outlines: the highest edge under a point. */
export function floor(outlines, [x, y]) {
  let best = null
  for (const line of outlines) {
    line.forEach((a, i) => {
      const b = line[(i + 1) % line.length]
      if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0]) || a[0] === b[0]) return
      const high = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
      if (high <= y && (best === null || high > best)) best = high
    })
  }
  return best
}
