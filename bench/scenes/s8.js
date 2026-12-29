// The herd of `aurochs` in plain JavaScript: the same rules, the same order of operations and the same
// digest as `games/aurochs/herd.blood` and `engine/land/ground.blood`. It imports nothing.
//
// It is written to be fast: typed arrays, no allocation in a step, and `Math.fround`, which V8 and JavaScriptCore
// compile to plain 32-bit arithmetic. The four sums `s0` to `s3` are the lanes of the SIMD kernel. They also
// let the processor run four additions at the same time.
const f = Math.fround
const { sqrt, abs, min, max } = Math
const DT = f(1 / 60), BIG = 12582912
const SIDE = 512, CELLS = SIDE * SIDE, LOOK = 24, BLOCKS = 64
const TOP = 33, PUSH = 400, NOWHERE = 1e9
const NEAR = f(1 / f(f(3.9) * f(3.9)))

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
  return { unit, range: (lo, hi) => f(f(lo) + f(f(f(hi) - f(lo)) * unit())) }
}

export class Herd {
  /** `waves` has the 32 floats of `Ground.k`. The library sine of Blood made them, so the caller gives them. */
  constructor(count, seed, waves) {
    const room = Math.floor((count + 3) / 4) * 4 + 4
    const column = v => new Float32Array(room).fill(v)
    this.count = count
    this.waves = waves
    this.x = column(NOWHERE); this.z = column(NOWHERE); this.vx = column(0); this.vz = column(0)
    this.stride = column(0); this.wake = column(0); this.pace = column(1); this.spare = column(0)
    this.key = new Uint32Array(room); this.order = new Uint32Array(room); this.start = new Uint32Array(CELLS + 1)
    this.pushX = column(0); this.pushZ = column(0)
    this.flow = new Float32Array(BLOCKS * BLOCKS * 4)
    const r = random(seed, 17), side = f(sqrt(f(count * 5.5)))
    for (let i = 0; i < count; i++) {
      this.x[i] = f(r.range(-0.5, 0.5) * side)
      this.z[i] = f(r.range(-0.5, 0.5) * side)
      this.vz[i] = -20
      this.wake[i] = 1
      this.stride[i] = r.unit()
      this.pace[i] = r.range(0.9, 1.1)
    }
  }

  step(lead) {
    this.sort()
    this.apart()
    this.collect()
    this.steer(lead)
    const { x, z } = this
    for (let i = this.count; i < x.length - 4; i++) { x[i] = NOWHERE; z[i] = NOWHERE }
  }

  sort() {
    const { count: n, x, z, key, order, start } = this
    const per = f(0.25)
    for (let i = 0; i < n; i++) key[i] = low(f(f(x[i] * per) + 256)) + low(f(z[i] * per)) * 512
    start.fill(0)
    for (let i = 0; i < n; i++) start[key[i] + 1]++
    let sum = 0
    for (let c = 0; c <= CELLS; c++) start[c] = sum += start[c]
    for (let i = 0; i < n; i++) order[start[key[i]]++] = i
    start.copyWithin(1, 0, CELLS)
    start[0] = 0
    this.x = this.gather(this.x); this.z = this.gather(this.z)
    this.vx = this.gather(this.vx); this.vz = this.gather(this.vz)
    this.stride = this.gather(this.stride); this.wake = this.gather(this.wake); this.pace = this.gather(this.pace)
    for (let i = n; i < this.x.length; i++) { this.x[i] = NOWHERE; this.z[i] = NOWHERE }
  }

  gather(from) {
    const { spare: to, order, count: n } = this
    for (let i = 0; i < n; i++) to[i] = from[order[i]]
    this.spare = from
    return to
  }

  apart() {
    const { count: n, x, z, start, pushX, pushZ } = this
    const last = x.length - 4, near = NEAR
    let i = 0
    while (i < n) {
      const col = low(f(f(x[i] * f(0.25)) + 256)), row = low(f(z[i] * f(0.25)))
      const end = min(start[row * SIDE + col + 1], n)
      const left = col === 0 ? 0 : col - 1, right = min(col + 2, SIDE)
      const above = ((row + SIDE - 1) % SIDE) * SIDE, here = row * SIDE, below = ((row + 1) % SIDE) * SIDE
      const a0 = start[above + left], a1 = min(start[above + right], a0 + LOOK, last)
      const b0 = start[here + left], b1 = min(start[here + right], b0 + LOOK, last)
      const c0 = start[below + left], c1 = min(start[below + right], c0 + LOOK, last)
      const first = i
      for (; i < end; i++) {
        const px = x[i], pz = z[i]
        let s0 = f(0), s1 = f(0), s2 = f(0), s3 = f(0), t0 = f(0), t1 = f(0), t2 = f(0), t3 = f(0)
        for (let k = 0; k < 3; k++) {
          const to = k === 0 ? a1 : k === 1 ? b1 : c1
          for (let j = k === 0 ? a0 : k === 1 ? b0 : c0; j < to; j += 4) {
            let dx = f(px - x[j]), dz = f(pz - z[j]), w = f(1 - f(f(f(dx * dx) + f(dz * dz)) * near))
            if (w > 0) { w = f(w * w); s0 = f(s0 + f(dx * w)); t0 = f(t0 + f(dz * w)) }
            dx = f(px - x[j + 1]); dz = f(pz - z[j + 1]); w = f(1 - f(f(f(dx * dx) + f(dz * dz)) * near))
            if (w > 0) { w = f(w * w); s1 = f(s1 + f(dx * w)); t1 = f(t1 + f(dz * w)) }
            dx = f(px - x[j + 2]); dz = f(pz - z[j + 2]); w = f(1 - f(f(f(dx * dx) + f(dz * dz)) * near))
            if (w > 0) { w = f(w * w); s2 = f(s2 + f(dx * w)); t2 = f(t2 + f(dz * w)) }
            dx = f(px - x[j + 3]); dz = f(pz - z[j + 3]); w = f(1 - f(f(f(dx * dx) + f(dz * dz)) * near))
            if (w > 0) { w = f(w * w); s3 = f(s3 + f(dx * w)); t3 = f(t3 + f(dz * w)) }
          }
        }
        pushX[i] = f(f(s0 + s1) + f(s2 + s3))
        pushZ[i] = f(f(t0 + t1) + f(t2 + t3))
      }
      if (i === first) i++
    }
  }

  collect() {
    const { count: n, x, z, vx, vz, wake, flow } = this
    flow.fill(0)
    const per = f(1 / 32)
    for (let i = 0; i < n; i++) {
      const c = (low6(f(z[i] * per)) * 64 + low6(f(x[i] * per))) * 4
      flow[c] += 1
      flow[c + 1] += vx[i]
      flow[c + 2] += vz[i]
      flow[c + 3] += max(wake[i], 0)
    }
  }

  steer(lead) {
    const { x, z, vx, vz, stride, wake, pace, pushX, pushZ, flow, waves } = this
    const n = x.length - 4
    const lx = f(lead.x), lz = f(lead.z), lvx = f(lead.vx), lvz = f(lead.vz), night = f(lead.night), call = f(lead.call)
    const ax = f(lx + f(lvx * f(0.9))), az = f(lz + f(lvz * f(0.9)))
    const per = f(1 / 32), F01 = f(0.01), HEAR = f(1 / 14400), SHOCK = f(1 / 4900), SOLO = f(f(-0.72) * TOP), SOLO2 = f(f(0.72) * TOP)
    const KICK = f(1 / 36), EPS = f(0.000001)
    const k17 = f(1.7), k35 = f(0.35), k22 = f(2.2), k12 = f(0.12), k24 = f(2.4), k16 = f(0.16), k01 = f(0.1), k09 = f(0.9)
    const k775 = f(0.775), k225 = f(0.225)
    for (let i = 0; i < n; i++) {
      const px = x[i], pz = z[i], ux = vx[i], uz = vz[i], was = wake[i]
      const bx = f(px * per), bz = f(pz * per)
      const gx = round(f(bx - 0.5)), gz = round(f(bz - 0.5)), fx = f(bx - gx), fz = f(bz - gz)
      const c0 = low6(gx), c1 = low6b(gx), r0 = low6(gz) * 64, r1 = low6b(gz) * 64
      const p = (r0 + c0) * 4, q = (r0 + c1) * 4, r = (r1 + c0) * 4, s = (r1 + c1) * 4
      const ma = blend(flow[p], flow[q], flow[r], flow[s], fx, fz)
      const mb = blend(flow[p + 1], flow[q + 1], flow[r + 1], flow[s + 1], fx, fz)
      const mc = blend(flow[p + 2], flow[q + 2], flow[r + 2], flow[s + 2], fx, fz)
      const md = blend(flow[p + 3], flow[q + 3], flow[r + 3], flow[s + 3], fx, fz)
      const each = f(1 / f(ma + F01)), mx = f(mb * each), mz = f(mc * each), mood = f(md * each)

      const dx = f(ax - px), dz = f(az - pz)
      const far = f(f(dx * dx) + f(dz * dz)), hear = f(call / f(1 + f(far * HEAR)))
      const ex = f(px - lx), ez = f(pz - lz), close = f(f(ex * ex) + f(ez * ez))
      const shock = f(f(f(max(f(1 - f(close * SHOCK)), 0) * 5) * call) + f(max(f(mood - k12), 0) * k22))
      const alive = was < 0 ? was : pz > night ? -1 : min(f(was + f(shock * DT)), 1)
      const run = max(alive, 0)

      const pull = f(f(hear * 9) / f(f(sqrt(far)) + 30))
      const wx = f(lvx + f(dx * pull)), wz = f(lvz + f(dz * pull)), trust = min(f(hear * k17), 1)
      const gox = f(wx * trust), goz = f(SOLO + f(f(wz + SOLO2) * trust))
      const tox = f(gox + f(f(mx - gox) * k35)), toz = f(goz + f(f(mz - goz) * k35)), slow = f(run * run)

      let hx = f(0), hz = f(0)
      for (let w = 0; w < 32; w += 4) {
        const kx = waves[w], kz = waves[w + 1], high = waves[w + 3]
        const t = f(f(f(px * kx) + f(pz * kz)) + waves[w + 2]), u = f(t - round(t))
        const bow = f(8 - f(16 * abs(u))), fold = f(k225 * abs(f(u * bow)))
        const d = f(f(high * f(f(bow + bow) - 8)) * f(f(k775 + fold) + fold))
        hx = f(hx + f(d * kx)); hz = f(hz + f(d * kz))
      }
      const steep = f(f(hx * hx) + f(hz * hz)), fall = f(f(5 + f(steep * 90)) * slow)
      const hard = f(PUSH * f(f(0.25) + f(slow * f(0.75)))), kick = f(max(f(1 - f(close * KICK)), 0) * 60)
      const cx = f(f(f(f(f(f(tox * slow) - ux) * k24) + f(pushX[i] * hard)) - f(hx * fall)) + f(ex * kick))
      const cz = f(f(f(f(f(f(toz * slow) - uz) * k24) + f(pushZ[i] * hard)) - f(hz * fall)) + f(ez * kick))
      let nx = f(ux + f(cx * DT)), nz = f(uz + f(cz * DT))

      const speed = f(sqrt(f(f(nx * nx) + f(nz * nz))))
      const climb = max(f(f(f(nx * hx) + f(nz * hz)) / f(speed + 1)), 0)
      const most = alive < 0 ? 0 : f(f(f(TOP * pace[i]) * f(k01 + f(run * k09))) / f(1 + f(climb * 1.5)))
      const keep = f(most / max(speed, f(most + EPS)))
      nx = f(nx * keep); nz = f(nz * keep)
      const step = f(stride[i] + f(f(min(speed, most) * DT) * k16))
      x[i] = f(px + f(nx * DT)); z[i] = f(pz + f(nz * DT))
      vx[i] = nx; vz[i] = nz
      stride[i] = f(step - round(f(step - 0.5)))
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

// The low bits of the nearest whole number, also for a negative one.
function low(v) { return round(v) & 511 }
function low6(v) { return round(v) & 63 }
function low6b(v) { return (round(v) + 1) & 63 }
function round(v) { return f(f(v + BIG) - BIG) }
function blend(a, b, c, d, fx, fz) {
  const lo = f(a + f(f(b - a) * fx)), hi = f(c + f(f(d - c) * fx))
  return f(lo + f(f(hi - lo) * fz))
}

/** The leader of the benchmark: at full speed in long curves. */
export function flight(l, tick) {
  const u = f(tick * f(0.0011)), turn = f(u - round(u))
  l.vx = f(f(turn * f(8 - f(16 * abs(turn)))) * 14)
  l.vz = -27
  l.x = f(l.x + f(l.vx * DT))
  l.z = f(l.z + f(l.vz * DT))
}

let herd, lead, tick
export function open(seed, animals, waves) {
  herd = new Herd(animals, seed, Float32Array.from(waves))
  lead = { x: 0, z: 0, vx: 0, vz: 0, night: 1e9, call: 1 }
  tick = 0
}
export function step() { flight(lead, tick++); herd.step(lead) }
export function hash() { return herd.hash() }

/** Gives this start to the C version, which has no random numbers. Call it after `open`. */
export function openC(c) {
  const n = herd.count
  c.open(n)
  new Float32Array(c.memory.buffer, c.ground(), 32).set(herd.waves)
  for (const [i, name] of ['x', 'z', 'vx', 'vz', 'stride', 'wake', 'pace'].entries()) new Float32Array(c.memory.buffer, c.column(i), n).set(herd[name].subarray(0, n))
}
