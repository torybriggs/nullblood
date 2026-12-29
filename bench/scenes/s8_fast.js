// The fastest plain JavaScript that we found for the herd of `aurochs`. The rules are the rules of `s8.js`, but the
// rounding and the order of the animals are not the same, so the digest is not the same. What is different:
//   - normal 64-bit numbers, and columns of 64-bit numbers
//   - the grid covers only the crowd, so the sort does not go through 262,144 cells in each step
//   - each pair of neighbours is one calculation: the push on one animal is the opposite of the push on the other
//   - the pair loop has no branch, and each wave of the ground is one short polynomial
// `bench/herd/equal.mjs` shows that a step has the same pairs of neighbours and the same result, to the rounding.
const { sqrt, abs, min, max, floor } = Math
const DT = 1 / 60, CELL = 4, BLOCKS = 64
const TOP = 33, PUSH = 400, NEAR = 1 / (3.9 * 3.9)

const bits = new Float32Array(1), word = new Uint32Array(bits.buffer)

// Random numbers: splitmix64 with two 32-bit halves is long, so the setup uses BigInt. A step does not use it.
const M = (1n << 64n) - 1n, GAMMA = 0x9e3779b97f4a7c15n, STREAM = 0x9e6c63d0876a3f6bn
function mix(z) {
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M
  return z ^ (z >> 31n)
}
function random(seed, stream) {
  let state = mix((BigInt(seed) * GAMMA + BigInt(stream) * STREAM + 1n) & M)
  const unit = () => { state = (state + GAMMA) & M; return Number(mix(state) >> 40n) / 16777216 }
  return { unit, range: (lo, hi) => ((lo) + (((hi) - (lo)) * unit())) }
}

export class Herd {
  /** `waves` has the 32 floats of `Ground.k`. The library sine of Blood made them, so the caller gives them. */
  constructor(count, seed, waves) {
    const column = () => new Float64Array(count)
    this.count = count
    this.waves = waves
    this.x = column(); this.z = column(); this.vx = column(); this.vz = column()
    this.stride = column(); this.wake = column().fill(1); this.pace = column(); this.spare = column()
    this.pushX = column(); this.pushZ = column(); this.slopeX = column(); this.slopeZ = column()
    this.key = new Uint32Array(count); this.order = new Uint32Array(count); this.start = new Uint32Array(1024)
    this.across = 0; this.cells = 0
    this.flow = new Float64Array(BLOCKS * BLOCKS * 4)
    const r = random(seed, 17), side = sqrt(count * 5.5)
    for (let i = 0; i < count; i++) {
      this.x[i] = r.range(-0.5, 0.5) * side
      this.z[i] = r.range(-0.5, 0.5) * side
      this.vz[i] = -20
      this.stride[i] = r.unit()
      this.pace[i] = r.range(0.9, 1.1)
    }
  }

  step(lead) {
    this.sort()
    this.apart()
    this.collect()
    this.slope(0)
    this.slope(16)
    this.steer(lead)
  }

  /** A counting sort by cell. The grid has one empty row at each end and one empty column at the right. */
  sort() {
    const { count: n, x, z, key, order } = this
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (let i = 0; i < n; i++) {
      x0 = min(x0, x[i]); x1 = max(x1, x[i])
      z0 = min(z0, z[i]); z1 = max(z1, z[i])
    }
    const across = floor((x1 - x0) / CELL) + 3, cells = across * (floor((z1 - z0) / CELL) + 3)
    if (this.start.length < cells + 2) this.start = new Uint32Array(cells * 2)
    const start = this.start
    for (let i = 0; i < n; i++) key[i] = ((z[i] - z0) * (1 / CELL) + 1 | 0) * across + ((x[i] - x0) * (1 / CELL) + 1 | 0)
    start.fill(0, 0, cells + 2)
    for (let i = 0; i < n; i++) start[key[i] + 2]++
    for (let c = 2; c < cells + 2; c++) start[c] += start[c - 1]
    for (let i = 0; i < n; i++) order[start[key[i] + 1]++] = i
    this.across = across; this.cells = cells
    this.x = this.gather(this.x); this.z = this.gather(this.z)
    this.vx = this.gather(this.vx); this.vz = this.gather(this.vz)
    this.stride = this.gather(this.stride); this.wake = this.gather(this.wake); this.pace = this.gather(this.pace)
  }

  gather(from) {
    const { spare: to, order, count: n } = this
    for (let i = 0; i < n; i++) to[i] = from[order[i]]
    this.spare = from
    return to
  }

  /** Each animal looks at the animals after it in its cell and the next one, and at the three cells of the next row. */
  apart() {
    const { x, z, start, pushX, pushZ, across, cells } = this
    pushX.fill(0); pushZ.fill(0)
    for (let c = across; c < cells - across; c++) {
      const from = start[c], end = start[c + 1]
      if (from === end) continue
      const here = start[c + 2], b0 = start[c + across - 1], b1 = start[c + across + 2]
      for (let i = from; i < end; i++) {
        const px = x[i], pz = z[i]
        let sx = pushX[i], sz = pushZ[i]
        for (let j = i + 1; j < here; j++) {
          const dx = px - x[j], dz = pz - z[j], w = max(1 - (dx * dx + dz * dz) * NEAR, 0), k = w * w, fx = dx * k, fz = dz * k
          sx += fx; sz += fz
          pushX[j] -= fx; pushZ[j] -= fz
        }
        for (let j = b0; j < b1; j++) {
          const dx = px - x[j], dz = pz - z[j], w = max(1 - (dx * dx + dz * dz) * NEAR, 0), k = w * w, fx = dx * k, fz = dz * k
          sx += fx; sz += fz
          pushX[j] -= fx; pushZ[j] -= fz
        }
        pushX[i] = sx; pushZ[i] = sz
      }
    }
  }

  /** The sum of the motion in each wide cell of 32 m. */
  collect() {
    const { count: n, x, z, vx, vz, wake, flow } = this
    flow.fill(0)
    for (let i = 0; i < n; i++) {
      const c = ((z[i] * (1 / 32) + 65536.5 & 63) * 64 + (x[i] * (1 / 32) + 65536.5 & 63)) * 4
      flow[c] += 1
      flow[c + 1] += vx[i]
      flow[c + 2] += vz[i]
      flow[c + 3] += max(wake[i], 0)
    }
  }

  /**
   * The slope of the ground: four of its eight waves. A sine is a parabola with one correction, so its slope is a
   * polynomial. Four waves in a loop leave all constants in registers. Eight waves take 1.6 times as long in V8.
   */
  slope(from) {
    const { count: n, x, z, slopeX, slopeZ, waves } = this, more = from > 0 ? 1 : 0
    const kx0 = waves[from + 0], kz0 = waves[from + 1], at0 = waves[from + 2], hx0 = waves[from + 3] * kx0, hz0 = waves[from + 3] * kz0
    const kx1 = waves[from + 4], kz1 = waves[from + 5], at1 = waves[from + 6], hx1 = waves[from + 7] * kx1, hz1 = waves[from + 7] * kz1
    const kx2 = waves[from + 8], kz2 = waves[from + 9], at2 = waves[from + 10], hx2 = waves[from + 11] * kx2, hz2 = waves[from + 11] * kz2
    const kx3 = waves[from + 12], kz3 = waves[from + 13], at3 = waves[from + 14], hx3 = waves[from + 15] * kx3, hz3 = waves[from + 15] * kz3
    for (let i = 0; i < n; i++) {
      const px = x[i], pz = z[i]
      const t0 = px * kx0 + pz * kz0 + at0, a0 = abs(t0 - floor(t0 + 0.5)), d0 = (8 - 32 * a0) * (0.775 + a0 * (3.6 - 7.2 * a0))
      const t1 = px * kx1 + pz * kz1 + at1, a1 = abs(t1 - floor(t1 + 0.5)), d1 = (8 - 32 * a1) * (0.775 + a1 * (3.6 - 7.2 * a1))
      const t2 = px * kx2 + pz * kz2 + at2, a2 = abs(t2 - floor(t2 + 0.5)), d2 = (8 - 32 * a2) * (0.775 + a2 * (3.6 - 7.2 * a2))
      const t3 = px * kx3 + pz * kz3 + at3, a3 = abs(t3 - floor(t3 + 0.5)), d3 = (8 - 32 * a3) * (0.775 + a3 * (3.6 - 7.2 * a3))
      slopeX[i] = slopeX[i] * more + d0 * hx0 + d1 * hx1 + d2 * hx2 + d3 * hx3
      slopeZ[i] = slopeZ[i] * more + d0 * hz0 + d1 * hz1 + d2 * hz2 + d3 * hz3
    }
  }

  steer(lead) {
    const { count: n, x, z, vx, vz, stride, wake, pace, pushX, pushZ, slopeX, slopeZ, flow } = this
    const { x: lx, z: lz, vx: lvx, vz: lvz, night, call } = lead
    const ax = lx + lvx * 0.9, az = lz + lvz * 0.9
    for (let i = 0; i < n; i++) {
      const px = x[i], pz = z[i], ux = vx[i], uz = vz[i], was = wake[i]
      // The offset is a multiple of 64 cells, so the numbers are positive and `| 0` is the floor.
      const bx = px * (1 / 32) + 65536, bz = pz * (1 / 32) + 65536, gx = bx | 0, gz = bz | 0, fx = bx - gx, fz = bz - gz
      const c0 = gx & 63, c1 = c0 + 1 & 63, r0 = (gz & 63) << 6, r1 = r0 + 64 & 4095
      const p = r0 + c0 << 2, q = r0 + c1 << 2, r = r1 + c0 << 2, s = r1 + c1 << 2
      const wq = fx * (1 - fz), ws = fx * fz, wp = 1 - fz - wq, wr = fz - ws
      const each = 1 / (flow[p] * wp + flow[q] * wq + flow[r] * wr + flow[s] * ws + 0.01)
      const mx = (flow[p + 1] * wp + flow[q + 1] * wq + flow[r + 1] * wr + flow[s + 1] * ws) * each
      const mz = (flow[p + 2] * wp + flow[q + 2] * wq + flow[r + 2] * wr + flow[s + 2] * ws) * each
      const mood = (flow[p + 3] * wp + flow[q + 3] * wq + flow[r + 3] * wr + flow[s + 3] * ws) * each

      const dx = ax - px, dz = az - pz, far = dx * dx + dz * dz, hear = call / (1 + far * (1 / 14400))
      const ex = px - lx, ez = pz - lz, close = ex * ex + ez * ez
      const shock = max(1 - close * (1 / 4900), 0) * 5 * call + max(mood - 0.12, 0) * 2.2
      const alive = was < 0 ? was : pz > night ? -1 : min(was + shock * DT, 1)
      const run = max(alive, 0), slow = run * run

      const pull = hear * 9 / (sqrt(far) + 30), trust = min(hear * 1.7, 1)
      const gox = (lvx + dx * pull) * trust, goz = -0.72 * TOP + (lvz + dz * pull + 0.72 * TOP) * trust
      const tox = gox + (mx - gox) * 0.35, toz = goz + (mz - goz) * 0.35

      const hx = slopeX[i], hz = slopeZ[i]
      const fall = (5 + (hx * hx + hz * hz) * 90) * slow, hard = PUSH * (0.25 + slow * 0.75), kick = max(1 - close * (1 / 36), 0) * 60
      const nx = ux + ((tox * slow - ux) * 2.4 + pushX[i] * hard - hx * fall + ex * kick) * DT
      const nz = uz + ((toz * slow - uz) * 2.4 + pushZ[i] * hard - hz * fall + ez * kick) * DT

      const speed = sqrt(nx * nx + nz * nz), climb = max((nx * hx + nz * hz) / (speed + 1), 0)
      const most = alive < 0 ? 0 : TOP * pace[i] * (0.1 + run * 0.9) / (1 + climb * 1.5)
      const keep = most / max(speed, most + 0.000001), go = stride[i] + min(speed, most) * DT * 0.16
      vx[i] = nx * keep; vz[i] = nz * keep
      x[i] = px + nx * keep * DT; z[i] = pz + nz * keep * DT
      stride[i] = go - floor(go)
      wake[i] = alive
    }
  }

  hash() {
    let a = 2166136261
    const { x, z, vx, vz, stride, wake, pace } = this
    for (let i = 0; i < this.count; i++) {
      for (const c of [x, z, vx, vz, stride, wake, pace]) {
        bits[0] = c[i] + 0
        a = Math.imul(a ^ word[0], 16777619)
      }
    }
    return a >>> 0
  }
}

/** The leader of the benchmark: at full speed in long curves. */
export function flight(l, tick) {
  const u = tick * 0.0011, turn = u - floor(u + 0.5)
  l.vx = turn * (8 - 16 * abs(turn)) * 14
  l.vz = -27
  l.x += l.vx * DT
  l.z += l.vz * DT
}

let herd, lead, tick
export function open(seed, animals, waves) {
  herd = new Herd(animals, seed, Float32Array.from(waves))
  lead = { x: 0, z: 0, vx: 0, vz: 0, night: 1e9, call: 1 }
  tick = 0
}
export function step() { flight(lead, tick++); herd.step(lead) }
export function hash() { return herd.hash() }
