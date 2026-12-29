// The bit planes of bench/scenes/s7_fast.js in C with WebAssembly SIMD: 128 cells in one vector. The same digest.
// This is what a three.js developer can load. `bench/smelt/rivals.mjs` builds and runs it. It has no powder, and all
// chunks are awake in the storm, so it does not keep a list of awake chunks. Blood does both.
typedef unsigned U;
typedef unsigned char B;
typedef unsigned long long L;
typedef L V __attribute__((vector_size(16)));
typedef signed char C __attribute__((vector_size(16)));
#define API(name) __attribute__((export_name(#name)))
#define IN static inline __attribute__((always_inline))
enum { STEP = 16, FALLS = 3, FLOWS = 5, NOISE = 4096 };

IN V all(L x) { return (V){x, x}; }
#ifdef __wasm_simd128__
IN int any(V v) { return __builtin_wasm_any_true_v128((C)v); }
#else
IN int any(V v) { return (v[0] | v[1]) != 0; }
#endif
// Cell j gets cell j + 1 (`next` is the vector to the right), or cell j - 1.
IN V left(V v, V next) { return (v >> 1) | (__builtin_shufflevector(v, next, 1, 2) << 63); }
IN V right(V v) { return (v << 1) | (__builtin_shufflevector(all(0), v, 0, 2) >> 63); }
IN V carry(V v) { return __builtin_shufflevector(v, all(0), 1, 2) >> 63; }
IN U ones(V v) { return __builtin_popcountll(v[0]) + __builtin_popcountll(v[1]); }
static const V ZERO = {0, 0}, EVEN = {0x5555555555555555ull, 0x5555555555555555ull};

static B noise[NOISE + 64];
static L table[8][NOISE];
static V planes[1025 * 32 * 16] __attribute__((aligned(64))), hot[1025 * 32 + 1];
static V liquid[33], water[33], space[33], stand[33];
static B bytes[4096 * 1024 + 64] __attribute__((aligned(16)));
static U n, tick, moved;
enum { H = 1024 };
static const B CODE[16] = {0, 14, 12, 4, 3, 1, 10, 9, 5, 13, 11, 15, 2}, KIND[16] = {0, 5, 12, 4, 3, 8, 0, 0, 0, 7, 6, 10, 2, 9, 1, 11};
static const B LIMIT[8] = {90, 150, 200, 220, 255, 130, 170, 190};

IN U next(U *s) { *s ^= *s << 13; *s ^= *s >> 17; return *s ^= *s << 5; }
static void put(U x, U y, U kind, U shade, U heat) {
    U i = y * n + (x >> 7), bit = x & 63, lane = (x >> 6) & 1, value = CODE[kind] | shade | heat << 8;
    for (U k = 0; k < 16; k++) planes[i * 16 + k][lane] |= (L)(value >> k & 1) << bit;
    if (heat) hot[i][lane] |= 1ull << bit;
}
API(open) void open(U seed, U size) {
    U w = size == 2 ? 4096 : 1024, s = 2463534242u;
    n = w / 128; tick = 0;
    for (U i = 0; i < NOISE + 64; i++) noise[i] = next(&s) >> 11;
    for (U t = 0; t < 8; t++) for (U o = 0; o < NOISE; o++) {
        L bits = 0;
        for (U j = 0; j < 64; j++) bits |= (L)(noise[o + j] < LIMIT[t]) << j;
        table[t][o] = bits;
    }
    __builtin_memset(planes, 0, sizeof planes); __builtin_memset(hot, 0, sizeof hot);
    for (U x = 0; x < w; x++) { put(x, 0, 1, 0, 0); put(x, H - 1, 1, 0, 0); }
    for (U y = 1; y < H - 1; y++) { put(0, y, 1, 0, 0); put(w - 1, y, 1, 0, 0); }
    s = (seed & 0xffff) + 77777;
    for (U y = 1; y < H - 1; y++) for (U x = 1; x < w - 1; x++) {
        // The first rival shifts this number with its sign, but only the low bits count.
        s ^= s << 13; s ^= s >> 17; s ^= s << 5;
        U curtain = x >> 5 & 7, shift = (y >> 7) * 37 % 50, full = (s & 255) < 128;
        U grain = curtain == 1 ? 4 : curtain == 3 ? 5 : curtain == 5 ? 8 : 3;
        U ledge = y % 128 == 40 && x % 128 > 20 + shift && x % 128 < 45 + shift;
        put(x, y, ledge ? 1 : full ? grain : 0, s >> 8 & 240, !ledge && full && grain == 8 ? 255 : 0);
    }
}
IN U roll(U y, U salt) {
    U h = tick * 0x9e3779b1u ^ y * 0x85ebca77u ^ salt * 0xc2b2ae3du;
    h = (h ^ h >> 15) * 0x2c1b3c6du;
    return (h ^ h >> 12) & 4095;
}
IN V dice(U t, U from, U s) { return (V){table[t][(from + s * 128) & 4095], table[t][(from + s * 128 + 64) & 4095]}; }
IN V mux(V m, V a, V b) { return b ^ ((a ^ b) & m); }

// The heavier cell b above goes into the cell a below.
IN V over(V a0, V a1, V a2, V a3, V b0, V b1, V b2, V b3) {
    V t = ((a1 ^ a2) & a3) ^ a1;
    return ~b3 & ((b2 & ~a2) | (~(b2 ^ a2) & ((b1 & ~t) | (~(b1 ^ t) & b0 & (a3 | ~a0)))));
}
#define TRADE(a, b, m) do { V x_ = ((a) ^ (b)) & (m); (a) ^= x_; (b) ^= x_; } while (0)
IN void swap(V *p, V *q, V m) {
    for (U k = 0; k < 8; k++) TRADE(p[k], q[k], m);
    V *i = hot + (p - planes) / 16, *j = hot + (q - planes) / 16;
    if (!any(*i | *j)) return;
    TRADE(*i, *j, m);
    for (U k = 8; k < 16; k++) TRADE(p[k], q[k], m);
}
// Cell j at p changes places with cell j + 1 at q.
IN void cross1(V *p, V *q, V *t, V m) { V x = (*p ^ left(*q, *t)) & m; *p ^= x; *q ^= right(x); *t ^= carry(x); }
static void cross(V *p, V *q, V m) {
    for (U k = 0; k < 8; k++) cross1(p + k, q + k, q + 16 + k, m);
    V *i = hot + (p - planes) / 16, *j = hot + (q - planes) / 16;
    if (!any(i[0] | j[0] | j[1])) return;
    cross1(i, j, j + 1, m);
    for (U k = 8; k < 16; k++) cross1(p + k, q + k, q + 16 + k, m);
}
IN void pair1(V *p, V *t, V m) { V x = (*p ^ left(*p, *t)) & m; *p ^= x ^ right(x); *t ^= carry(x); }
static void beside(V *p, V m) {
    for (U k = 0; k < 8; k++) pair1(p + k, p + 16 + k, m);
    V *i = hot + (p - planes) / 16;
    if (!any(i[0] | i[1])) return;
    pair1(i, i + 1, m);
    for (U k = 8; k < 16; k++) pair1(p + k, p + 16 + k, m);
}
static U fall(U y) {
    U count = 0;
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *q = p + n * 16;
        V m = over(p[0], p[1], p[2], p[3], q[0], q[1], q[2], q[3]);
        if (any(m)) { count += ones(m); swap(p, q, m); }
    }
    return count;
}
static U falls(U y) {
    U count = 0;
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *q = p + n * 16, *r = q + n * 16, *u = r + n * 16;
        V a[4], b[4], c[4], d[4];
        for (U k = 0; k < 4; k++) { a[k] = p[k]; b[k] = q[k]; c[k] = r[k]; d[k] = u[k]; }
        V m1 = over(c[0], c[1], c[2], c[3], d[0], d[1], d[2], d[3]);
        for (U k = 0; k < 4; k++) TRADE(c[k], d[k], m1);
        V m2 = over(b[0], b[1], b[2], b[3], c[0], c[1], c[2], c[3]);
        for (U k = 0; k < 4; k++) TRADE(b[k], c[k], m2);
        V m3 = over(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]);
        for (U k = 0; k < 4; k++) TRADE(a[k], b[k], m3);
        if (!any(m1 | m2 | m3)) continue;
        count += ones(m3);
        for (U k = 0; k < 4; k++) { p[k] = a[k]; q[k] = b[k]; r[k] = c[k]; u[k] = d[k]; }
#define FALL3(p, q, r, u) do { V e = p, f = q, g = r, h = u; TRADE(g, h, m1); TRADE(f, g, m2); TRADE(e, f, m3); p = e; q = f; r = g; u = h; } while (0)
        for (U k = 4; k < 8; k++) FALL3(p[k], q[k], r[k], u[k]);
        V *i = hot + y * n + s;
        if (!any(i[0] | i[n] | i[2 * n] | i[3 * n])) continue;
        FALL3(i[0], i[n], i[2 * n], i[3 * n]);
        for (U k = 8; k < 16; k++) FALL3(p[k], q[k], r[k], u[k]);
    }
    return count;
}
static U slide(U y, U lean, U from) {
    U count = 0;
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *q = p + n * 16, a[4], b[4];
        for (U k = 0; k < 4; k++) {
            a[k] = lean ? left(p[k], p[k + 16]) : p[k];
            b[k] = lean ? q[k] : left(q[k], q[k + 16]);
        }
        V can = over(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]);
        if (!any(can)) continue;
        V deep = mux(b[0], dice(2, from, s), dice(1, from, s)), wet = mux(b[0], dice(4, from, s), dice(0, from, s));
        V m = can & mux(b[2], deep, mux(b[1], wet, dice(3, from, s)));
        if (!any(m)) continue;
        count += ones(m);
        if (lean) cross(q, p, m); else cross(p, q, m);
    }
    return count;
}
static void flows(U y) {
    V some = ZERO;
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *u = p - n * 16;
        some |= liquid[s] = p[0] & ~p[3];
        water[s] = liquid[s] & p[1];
        space[s] = (p[3] & ~p[2]) | ~(p[0] | p[1] | p[2] | p[3]);
        stand[s] = (u[3] & u[2]) | (~u[3] & (u[0] | u[1] | u[2]));
    }
    if (!any(some)) return;
    for (U pass = 0; pass < FLOWS; pass++) {
        V *Q = pass < 3 ? liquid : water;
        V mask = (tick + pass) & 1 ? ~EVEN : EVEN;
        for (U s = 0; s < n; s++) {
            V g = Q[s] & stand[s], h = Q[s + 1] & stand[s + 1];
            V m = ((g & left(space[s], space[s + 1])) | (left(g, h) & space[s])) & mask;
            if (!any(m)) continue;
            pair1(liquid + s, liquid + s + 1, m); pair1(water + s, water + s + 1, m); pair1(space + s, space + s + 1, m);
            beside(planes + (y * n + s) * 16, m);
        }
    }
}
IN void leads(const V *p, V *out) {
    V k0 = p[0], k1 = p[1], k2 = p[2], k3 = p[3];
    out[3] = k0 & ~(k2 & k1);
    out[1] = (~k3 & (k2 | (k1 & k0))) | (k3 & ~k2 & ~k0);
    out[0] = ~(out[3] | out[1]);
    out[2] = k0 & (k1 ^ k3);
}
// d = min(|a - b| >> 2, the smaller lead). It gives the cells where a is colder.
IN V share(const V *a, const V *b, const V *l, const V *r, V *d) {
    V s[8], q[8], c = ZERO, z = ZERO;
    for (U i = 0; i < 8; i++) { V x = a[i] ^ b[i]; s[i] = x ^ c; c = (~a[i] & b[i]) | (~x & c); }
    V less = c;
    c = less & ~(s[0] | s[1]);
    for (U i = 2; i < 8; i++) { V x = s[i] ^ less; q[i - 2] = x ^ c; c &= x; }
    for (U i = 0; i < 4; i++) z = (~l[i] & r[i]) | (~(l[i] ^ r[i]) & z);
    c = ZERO;
    for (U i = 0; i < 4; i++) { d[i] = mux(z, l[i], r[i]); c = (~q[i] & d[i]) | (~(q[i] ^ d[i]) & c); }
    c &= ~(q[4] | q[5]);
    for (U i = 0; i < 4; i++) d[i] = mux(c, q[i], d[i]);
    return less;
}
// a + d where `add` is set, or else a - d.
IN void change(V *a, const V *d, V add) {
    V c = ZERO, n = ~add;
    for (U i = 0; i < 8; i++) { V k = i < 4 ? d[i] : ZERO, x = a[i] ^ k, y = a[i] ^ n; a[i] = x ^ c; c = (y & k) | (c & (y ^ k)); }
}
IN void upward(V *p, V *q, V mask) {
    V l[4], r[4], d[4];
    leads(p, l); leads(q, r);
    V less = share(p + 8, q + 8, l, r, d);
    for (U i = 0; i < 4; i++) d[i] &= mask;
    if (!any(d[0] | d[1] | d[2] | d[3])) return;
    change(p + 8, d, less); change(q + 8, d, ~less);
    hot[(q - planes) / 16] |= hot[(p - planes) / 16];
}
IN void sideways(V *p, U odd) {
    V v[8], b[8], l[4], r[4], d[4], t[4];
    leads(p, l); leads(p + 16, t);
    for (U i = 0; i < 8; i++) v[i] = odd ? left(p[8 + i], p[24 + i]) : p[8 + i];
    for (U i = 0; i < 4; i++) { if (odd) l[i] = left(l[i], t[i]); r[i] = l[i] >> 1; }
    for (U i = 0; i < 8; i++) b[i] = v[i] >> 1;
    V less = share(v, b, l, r, d) & EVEN;
    for (U i = 0; i < 4; i++) { d[i] &= EVEN; d[i] |= d[i] << 1; }
    if (!any(d[0] | d[1] | d[2] | d[3])) return;
    change(v, d, less | ((~less & EVEN) << 1));
    if (!odd) { for (U i = 0; i < 8; i++) p[8 + i] = v[i]; return; }
    const V first = {1, 0};
    for (U i = 0; i < 8; i++) { p[8 + i] = (p[8 + i] & first) | right(v[i]); p[24 + i] = (p[24 + i] & ~first) | carry(v[i]); }
    hot[(p - planes) / 16 + 1] |= first;
}
static void warm(U y, U odd, U cool) {
    const V sixteenth = all(0x0001000100010001ull), first = {1, 0};
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *q = p + n * 16, *i = hot + y * n + s;
        V k0 = p[0], k1 = p[1], k2 = p[2], k3 = p[3], more = odd ? i[1] & first : ZERO;
        if (!any(i[0] | i[n] | more | (k3 & ~k2) | (~k3 & k2 & k0))) continue;
        // In an odd row, each 16th cell gives heat to the side before it gives heat up. The vector before did it for cell 0.
        V late = odd ? sixteenth & ~first : ZERO;
        if (any(i[0] | i[n])) upward(p, q, ~late);
        if (any(i[0] | i[n] | more)) {
            sideways(p, odd);
            if (odd) upward(p, q, late);
        }
        V h0 = p[8], h1 = p[9], h2 = p[10], h3 = p[11], h4 = p[12], h5 = p[13], h6 = p[14], h7 = p[15];
        V wet = k0 & ~k3, wall = k3 & k2 & ~k1, gas = k3 & ~k2;
        V boil = wet & k1 & (h7 | (h6 & h5 & (h4 | (h3 & h2 & h1 & h0))));
        V burn = wet & ~k2 & ~k1 & (h7 | (h6 & h5 & h4 & h3 & (h2 | h1 | h0)));
        V melt = wall & k0 & h7 & (h6 | h5 | h4 | (h3 & h2 & (h1 | h0)));
        V gone = wall & ~k0 & h7 & h6 & (h5 | (h4 & h3));
        V set = wet & k2 & ~(h7 | (h6 & (h5 | (h4 & h3 & (h2 | h1)))));
        V rain = gas & k1 & k0 & ~(h7 | h6 | (h5 & (h4 | h3)));
        V thin = gas & ~k0 & ~(h7 | h6 | h5 | (h4 & h3 & h2 & h1));
        V out = gas & ~k1 & ~(h7 | h6 | (h5 & h4 & h3 & h2));
        if (any(boil | burn | melt | gone | set | rain | thin | out)) {
            p[3] = k3 ^= boil | burn | melt | set | rain | thin;
            p[2] = k2 ^= gone;
            p[1] = k1 ^= thin | out;
            p[0] = k0 ^= out | gone;
            V z = burn & ~(h7 & h6 & h5 & h4 & h3 & (h2 | h1));
            p[15] |= z; p[14] |= z; p[13] |= z; p[12] |= z; p[11] |= z; p[10] &= ~z; p[9] |= z; p[8] &= ~z;
        }
        V some = ZERO;
        for (U k = 8; k < 16; k++) some |= p[k];
        if (cool && any(some)) {
            V air = ~(k0 | k1 | k2 | k3), smoke = k3 & ~k2 & ~k0, fire = k3 & ~k2 & ~k1;
            V c[4] = {(k0 & (k3 | k2)) | (k3 & k2 & k1) | (~k3 & ~k2 & k1 & ~k0), (~k2 & k1) | (k2 & ~k1 & ~k0) | (~k3 & ~k2 & ~k1 & k0), air | smoke, air | fire};
            V b = ZERO;
            for (U k = 0; k < 8; k++) { V d = k < 4 ? c[k] : ZERO, h = p[8 + k], x = h ^ d; p[8 + k] = x ^ b; b = (~h & d) | (~x & b); }
            some = ZERO;
            for (U k = 8; k < 16; k++) some |= p[k] &= ~b;
        }
        *i = some;
    }
}
IN V chance(V k0, V k1, U from, U s) { return mux(k0, mux(k1, dice(7, from, s), dice(6, from, s)), dice(5, from, s)); }
IN V full(const V *p) { return p[0] | p[1] | p[2] | p[3]; }
static void drift(U y) {
    V some = ZERO;
    for (U s = 0; s < n; s++) { const V *p = planes + (y * n + s) * 16; some |= p[3] & ~p[2]; }
    if (!any(some)) return;
    U lean = (tick + y) & 1, one = roll(y, 2), two = roll(y, 3), three = roll(y, 4);
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *q = p + n * 16;
        V m = p[3] & ~p[2] & chance(p[0], p[1], one, s) & ~full(q);
        if (any(m)) swap(p, q, m);
    }
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16, *q = p + n * 16, m;
        if (lean) m = left(p[3] & ~p[2], p[19] & ~p[18]) & chance(left(p[0], p[16]), left(p[1], p[17]), two, s) & ~full(q);
        else m = p[3] & ~p[2] & chance(p[0], p[1], two, s) & ~left(full(q), full(q + 16));
        if (!any(m)) continue;
        if (lean) cross(q, p, m); else cross(p, q, m);
    }
    U odd = tick & 1;
    for (U s = 0; s < n; s++) {
        V *p = planes + (y * n + s) * 16;
        V g = p[3] & ~p[2], k0 = p[0], k1 = p[1], air = ~full(p);
        if (odd) { g = left(g, p[19] & ~p[18]); k0 = left(k0, p[16]); k1 = left(k1, p[17]); air = left(air, ~full(p + 16)); }
        V go = g & chance(k0, k1, three, s), m = ((go & (air >> 1)) | ((go >> 1) & air)) & EVEN;
        // The last pair of an odd row has its left cell at 127, so the shift keeps it.
        if (any(m)) beside(p, odd ? right(m) : m);
    }
}
static void lift(void) {
    for (U k = 0; k < FALLS; k++) for (U s = 0; s < n; s++) {
        V *p = planes + ((1 + k) * n + s) * 16, *q = planes + ((H - 1 - FALLS + k) * n + s) * 16;
        V m = all(~0ull);
        if (s == 0) m[0] &= ~1ull;
        if (s == n - 1) m[1] &= ~(1ull << 63);
        swap(p, q, m);
        V gold = q[0] & ~q[1] & q[2] & m;
        q[3] &= ~gold;
        for (U i = 8; i < 16; i++) q[i] |= gold;
        hot[(q - planes) / 16] |= gold;
    }
}
API(step) void step(void) {
    tick++;
    fall(0); fall(1); fall(0);
    U count = 0;
    for (U y = 0; y < H - 1; y++) {
        if (y + 2 < H - 1) count += falls(y);
        else { if (y + 1 < H - 1) fall(y + 1); count += fall(y); }
        U lean = (tick + y) & 1;
        count += slide(y, lean, roll(y, 1));
        if (y) flows(y);
        warm(y, lean, (tick + y) % 4 == 0);
    }
    moved = count;
    for (U y = H - 1; y-- > 0;) drift(y);
    lift();
}
API(moves) U moves(void) { return moved; }
static U digest(U h) {
    U a = h, b = h ^ 0x9e3779b9u, c = h ^ 0x7f4a7c15u, d = h ^ 0x85ebca6bu, *x = (U *)bytes, m = 16777619;
    for (U i = 0; i < (n * 128 * H + 64) / 4; i += 4) { a = (a ^ x[i]) * m; b = (b ^ x[i + 1]) * m; c = (c ^ x[i + 2]) * m; d = (d ^ x[i + 3]) * m; }
    U out = 2166136261u;
    out = (out ^ a ^ a >> 15) * m; out = (out ^ b ^ b >> 15) * m; out = (out ^ c ^ c >> 15) * m;
    return (out ^ d ^ d >> 15) * m;
}
API(hash) U hash(void) {
    U h = tick;
    for (U part = 0; part < 16; part += 8) {
        for (U i = 0; i < n * 128 * H + 64; i++) {
            U v = 0;
            for (U k = 8; k-- > 0;) v = v << 1 | (planes[(i >> 7) * 16 + part + k][i >> 6 & 1] >> (i & 63) & 1);
            bytes[i] = part ? v : (v & 240) | KIND[v & 15];
        }
        h = digest(h);
    }
    return h;
}
