// The herd of `aurochs` in C with WebAssembly SIMD: the steps of games/aurochs/herd.blood, with the same digest.
// This is what a three.js developer can load. `bench/herd/run.mjs` builds and runs it. The caller fills the columns.
#include <wasm_simd128.h>
typedef unsigned U;
typedef float F;
typedef F V __attribute__((vector_size(16), aligned(4)));
#define API(name) __attribute__((export_name(#name)))
#define IN static inline __attribute__((always_inline))
enum { SIDE = 512, CELLS = SIDE * SIDE, LOOK = 24, ROOM = 100008 };
#define DT (1.0f / 60.0f)
#define BIG 12582912.0f
#define TOP 33.0f
#define FAR 1.0e9f

IN V all(F x) { return (V){x, x, x, x}; }
IN V vmax(V a, V b) { return (V)wasm_f32x4_max((v128_t)a, (v128_t)b); }
IN V vmin(V a, V b) { return (V)wasm_f32x4_min((v128_t)a, (v128_t)b); }
IN V vabs(V a) { return (V)wasm_f32x4_abs((v128_t)a); }
IN V root(V a) { return (V)wasm_f32x4_sqrt((v128_t)a); }
IN V pick(v128_t m, V a, V b) { return (V)wasm_v128_bitselect((v128_t)a, (v128_t)b, m); }
IN V whole(V v) { return (v + all(BIG)) - all(BIG); }
IN U low(F v, U mask) { union { F f; U u; } b = {v + BIG}; return b.u & mask; }
IN V load(const F *p) { return (V)wasm_v128_load(p); }
IN void store(F *p, V v) { wasm_v128_store(p, (v128_t)v); }

// x, z, vx, vz, stride, wake, pace, and one more column for the sort.
static F room[8][ROOM], pushX[ROOM], pushZ[ROOM], flow[64 * 64 * 4], waves[32];
static F *c[8];
static U key[ROOM], order[ROOM], start[CELLS + 1], n, tick;
static F lx, lz, lvx, lvz;

API(column) F *column(U i) { return room[i]; }
API(ground) F *ground(void) { return waves; }
API(open) void open(U count) {
    n = count; tick = 0; lx = lz = 0;
    for (U k = 0; k < 8; k++) { c[k] = room[k]; for (U i = 0; i < ROOM; i++) room[k][i] = k < 2 ? FAR : k == 6 ? 1 : 0; }
}
static void sort(void) {
    for (U i = 0; i < n; i++) key[i] = low(c[0][i] * 0.25f + 256.0f, 511) + low(c[1][i] * 0.25f, 511) * 512;
    // An empty row of the grid has one number in all its cells. `start` goes back to the first place while a cell fills.
    unsigned char used[SIDE] = {0};
    for (U i = 0; i < n; i++) used[key[i] / SIDE] = 1;
    for (U r = 0; r < SIDE; r++) if (used[r]) __builtin_memset(start + r * SIDE, 0, SIDE * sizeof(U));
    for (U i = 0; i < n; i++) start[key[i]]++;
    U sum = 0;
    for (U r = 0; r < SIDE; r++) for (U *p = start + r * SIDE, *e = p + SIDE; p < e; p++) {
        if (used[r]) sum += *p;
        *p = sum;
    }
    start[CELLS] = sum;
    for (U i = n; i-- > 0;) order[--start[key[i]]] = i;
    for (U k = 0; k < 7; k++) {
        F *to = c[7], *from = c[k];
        for (U i = 0; i < n; i++) to[i] = from[order[i]];
        c[7] = from; c[k] = to;
    }
    for (U i = n; i < ROOM; i++) c[0][i] = c[1][i] = FAR;
}
#define MIN(a, b) ((a) < (b) ? (a) : (b))
static void apart(void) {
    const F *x = c[0], *z = c[1];
    const V one = all(1), zero = all(0), near = all(1.0f / (3.9f * 3.9f));
    U last = (n + 3) / 4 * 4;
    for (U i = 0; i < n;) {
        U col = low(x[i] * 0.25f + 256.0f, 511), row = low(z[i] * 0.25f, 511), end = MIN(start[row * SIDE + col + 1], n);
        U left = col ? col - 1 : 0, right = MIN(col + 2, SIDE), from[3], to[3], first = i;
        for (U k = 0; k < 3; k++) {
            U base = (row + k + SIDE - 1) % SIDE * SIDE;
            from[k] = start[base + left];
            to[k] = MIN(MIN(start[base + right], from[k] + LOOK), last);
        }
        for (; i < end; i++) {
            V px = all(x[i]), pz = all(z[i]), sx = zero, sz = zero;
            for (U k = 0; k < 3; k++) for (U j = from[k]; j < to[k]; j += 4) {
                V dx = px - load(x + j), dz = pz - load(z + j), w = vmax(one - (dx * dx + dz * dz) * near, zero), q = w * w;
                sx = sx + dx * q; sz = sz + dz * q;
            }
            pushX[i] = (sx[0] + sx[1]) + (sx[2] + sx[3]);
            pushZ[i] = (sz[0] + sz[1]) + (sz[2] + sz[3]);
        }
        if (i == first) i++;
    }
}
static void collect(void) {
    __builtin_memset(flow, 0, sizeof flow);
    for (U i = 0; i < n; i++) {
        F *f = flow + (low(c[1][i] * (1.0f / 32), 63) * 64 + low(c[0][i] * (1.0f / 32), 63)) * 4, w = c[5][i];
        store(f, load(f) + (V){1, c[2][i], c[3][i], w > 0 ? w : 0});
    }
}
IN V around(F gx, F gz, F fx, F fz) {
    U c0 = low(gx, 63), c1 = (c0 + 1) & 63, r0 = low(gz, 63) * 64, r1 = (r0 + 64) & 4095;
    V a = load(flow + (r0 + c0) * 4), b = load(flow + (r1 + c0) * 4), k = all(fx);
    V lo = a + (load(flow + (r0 + c1) * 4) - a) * k, hi = b + (load(flow + (r1 + c1) * 4) - b) * k;
    return lo + (hi - lo) * all(fz);
}
static void steer(void) {
    const V dt = all(DT), zero = all(0), one = all(1), half = all(0.5f), call = one, night = all(FAR);
    const V ax = all(lx + lvx * 0.9f), az = all(lz + lvz * 0.9f), vlx = all(lvx), vlz = all(lvz);
    for (U k = 0; k < (n + 3) / 4 * 4; k += 4) {
        V px = load(c[0] + k), pz = load(c[1] + k), ux = load(c[2] + k), uz = load(c[3] + k), was = load(c[5] + k);
        V bx = px * all(1.0f / 32), bz = pz * all(1.0f / 32), gx = whole(bx - half), gz = whole(bz - half), fx = bx - gx, fz = bz - gz;
        V m0 = around(gx[0], gz[0], fx[0], fz[0]), m1 = around(gx[1], gz[1], fx[1], fz[1]);
        V m2 = around(gx[2], gz[2], fx[2], fz[2]), m3 = around(gx[3], gz[3], fx[3], fz[3]);
        V t0 = __builtin_shufflevector(m0, m1, 0, 4, 1, 5), t1 = __builtin_shufflevector(m2, m3, 0, 4, 1, 5);
        V t2 = __builtin_shufflevector(m0, m1, 2, 6, 3, 7), t3 = __builtin_shufflevector(m2, m3, 2, 6, 3, 7);
        V each = one / (__builtin_shufflevector(t0, t1, 0, 1, 4, 5) + all(0.01f));
        V mx = __builtin_shufflevector(t0, t1, 2, 3, 6, 7) * each, mz = __builtin_shufflevector(t2, t3, 0, 1, 4, 5) * each;
        V mood = __builtin_shufflevector(t2, t3, 2, 3, 6, 7) * each;

        V dx = ax - px, dz = az - pz, far = dx * dx + dz * dz, hear = call / (one + far * all(1.0f / 14400.0f));
        V ex = px - all(lx), ez = pz - all(lz), close = ex * ex + ez * ez;
        V shock = vmax(one - close * all(1.0f / 4900.0f), zero) * all(5) * call + vmax(mood - all(0.12f), zero) * all(2.2f);
        V up = vmin(was + shock * dt, one);
        V alive = pick(wasm_f32x4_lt((v128_t)was, (v128_t)zero), was, pick(wasm_f32x4_gt((v128_t)pz, (v128_t)night), all(-1), up));
        V run = vmax(alive, zero), slow = run * run;

        V pull = hear * all(9) / (root(far) + all(30)), wx = vlx + dx * pull, wz = vlz + dz * pull, trust = vmin(hear * all(1.7f), one);
        V gox = wx * trust, goz = all(-0.72f * TOP) + (wz + all(0.72f * TOP)) * trust;
        V tox = gox + (mx - gox) * all(0.35f), toz = goz + (mz - goz) * all(0.35f);

        V hx = zero, hz = zero;
        for (U i = 0; i < 32; i += 4) {
            V kx = all(waves[i]), kz = all(waves[i + 1]), t = px * kx + pz * kz + all(waves[i + 2]), u = t - whole(t);
            V bow = all(8) - all(16) * vabs(u), fold = all(0.225f) * vabs(u * bow);
            V d = all(waves[i + 3]) * (bow + bow - all(8)) * (all(0.775f) + fold + fold);
            hx = hx + d * kx; hz = hz + d * kz;
        }
        V fall = (all(5) + (hx * hx + hz * hz) * all(90)) * slow, hard = all(400) * (all(0.25f) + slow * all(0.75f));
        V kick = vmax(one - close * all(1.0f / 36.0f), zero) * all(60);
        V cx = (tox * slow - ux) * all(2.4f) + load(pushX + k) * hard - hx * fall + ex * kick;
        V cz = (toz * slow - uz) * all(2.4f) + load(pushZ + k) * hard - hz * fall + ez * kick;
        V nx = ux + cx * dt, nz = uz + cz * dt, speed = root(nx * nx + nz * nz);
        V climb = vmax((nx * hx + nz * hz) / (speed + one), zero);
        V most = pick(wasm_f32x4_lt((v128_t)alive, (v128_t)zero), zero, all(TOP) * load(c[6] + k) * (all(0.1f) + run * all(0.9f)) / (one + climb * all(1.5f)));
        V keep = most / vmax(speed, most + all(0.000001f));
        nx = nx * keep; nz = nz * keep;
        V go = load(c[4] + k) + vmin(speed, most) * dt * all(0.16f);
        store(c[0] + k, px + nx * dt); store(c[1] + k, pz + nz * dt); store(c[2] + k, nx); store(c[3] + k, nz);
        store(c[4] + k, go - whole(go - half)); store(c[5] + k, alive);
    }
    for (U i = n; i < ROOM; i++) c[0][i] = c[1][i] = FAR;
}
API(step) void step(void) {
    F u = (F)tick++ * 0.0011f, turn = u - (u + BIG - BIG);
    lvx = turn * (8.0f - 16.0f * __builtin_fabsf(turn)) * 14.0f;
    lvz = -27.0f;
    lx += lvx * DT;
    lz += lvz * DT;
    sort(); apart(); collect(); steer();
}
API(hash) U hash(void) {
    U a = 2166136261u;
    for (U i = 0; i < n; i++) for (U k = 0; k < 7; k++) {
        union { F f; U u; } b = {c[k][i] + 0.0f};
        a = (a ^ b.u) * 16777619u;
    }
    return a;
}
