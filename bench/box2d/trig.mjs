// The sin, cos and atan2 of Blood's std (std/math/trig.blood, atan.blood at v0.0.26), bit for bit.
// Copyright (c) 2026 Anomaly, MIT: THIRD-PARTY-NOTICES.md.
// With these functions in `Math`, planck and `nullblood.box2d` must give the same bits.
const HALF_PI = [1.570796325802803, 9.920935739593517e-10, 5.721188709663575e-18, 1.6446256936324258e-26], HALF_PI_TAIL = HALF_PI[2] + HALF_PI[3];
const ROUND_MAGIC = 6755399441055744; // Rounds a small number to the nearest integer, a half to the even one.
const f64 = new Float64Array(1), u64 = new BigUint64Array(f64.buffer);
export const bits = (x) => ((f64[0] = x), u64[0]);
const fromBits = (b) => ((u64[0] = b), f64[0]);
const HALF_PI_4_HI = fromBits(0x3a945c06e0000000n), HALF_PI_4_LO = fromBits(0x38ccd129024e088an);

const twoSum = (a, b) => {
  const s = a + b, t = s - a;
  return [s, a - (s - t) + (b - t)];
};
const sinKernel = (x, y) => {
  const z = x * x, w = z * z;
  const q = (-0.1666666666666663 + z * 0.008333333333322118)
    + w * ((-0.0001984126982958954 + z * 2.7557313621385676e-6) + w * (-2.5050747762850355e-8 + z * 1.5896230157221844e-10));
  const corr = (x * z) * q;
  return y === 0 ? x + corr : x + (corr + (y - (0.5 * z) * y));
};
const cosKernel = (x, y) => {
  const z = x * x, w = z * z;
  const s = (0.041666666666666595 - z * 0.0013888888888873056)
    + w * ((2.4801587288851704e-5 - z * 2.755731417929674e-7) + w * (2.087570084197473e-9 - z * 1.1358536521387682e-11));
  const poly = w * s, hz = 0.5 * z, a = 1 - hz, lo = (1 - a) - hz;
  return y === 0 ? a + (lo + poly) : a + ((lo + poly) - y * x);
};
const reduce = (x) => {
  const q = (x * 0.6366197723675814 + ROUND_MAGIC) - ROUND_MAGIC, k = ((q % 4) + 4) % 4;
  const hi = x - q * HALF_PI[0], p = q * HALF_PI[1], h = hi - p;
  if (Math.abs(h) >= 3.0517578125e-5) {
    const corr = ((hi - h) - p) - q * HALF_PI_TAIL, r = h + corr;
    return [k, r, corr - (r - h)];
  }
  const [h1, e1] = twoSum(hi, -p);
  const [h2, e2] = twoSum(h1, -q * HALF_PI[2]), [h3, e3] = twoSum(h2, -q * HALF_PI_4_HI), [h4, e4] = twoSum(h3, -q * HALF_PI_4_LO);
  return [k, ...twoSum(h4, ((e1 + e2) + e3) + e4)];
};
const PRIMARY = 0.7853981633974482;
export function sin(x) {
  if (Math.abs(x) < PRIMARY) return x === 0 ? x : sinKernel(x, 0);
  const [k, r, rl] = reduce(x), v = k % 2 === 0 ? sinKernel(r, rl) : cosKernel(r, rl);
  return k < 2 ? v : -v;
}
export function cos(x) {
  if (Math.abs(x) < PRIMARY) return cosKernel(Math.abs(x), 0);
  const [k, r, rl] = reduce(x), v = k % 2 === 0 ? cosKernel(r, rl) : sinKernel(r, rl);
  return k === 1 || k === 2 ? -v : v;
}

const PIO2 = [1.5707963267948966, 6.123233995736766e-17], PIO4 = [0.7853981633974483, 3.061616997868383e-17];
const HALF = [4.636476090008061e-1, 2.2698777452961687e-17], THREE = [9.82793723247329e-1, 1.3903311031230998e-17];
const poly = (z, [hi, lo]) => {
  const w = z * z, w2 = w * w;
  const s1 = w * (3.333333333333293e-1 + w2 * (1.4285714272503466e-1 + w2 * (9.090887133436507e-2 + w2 * (6.661073137387531e-2
    + w2 * (4.9768779946159324e-2 + w2 * 1.6285820115365782e-2)))));
  const s2 = w2 * (-1.9999999999876483e-1 + w2 * (-1.1111110405462356e-1 + w2 * (-7.69187620504483e-2 + w2 * (-5.8335701337905735e-2
    + w2 * -3.6531572744216916e-2))));
  return hi - ((z * (s1 + s2) - lo) - z);
};
const split = (a) => { const c = 134217729 * a; return c - (c - a); };
const productError = (a, b, p) => {
  const ah = split(a), al = a - ah, bh = split(b), bl = b - bh;
  return ((ah * bh - p) + ah * bl + al * bh) + al * bl;
};
const atan = (a) => {
  if (a < 2 ** -28) return a;
  if (a < 0.4375) return poly(a, [0, 0]);
  if (a < 0.6875) return poly((2 * a - 1) / (2 + a), HALF);
  if (a < 1.1875) return poly((a - 1) / (a + 1), PIO4);
  if (a < 2.4375) return poly((a - 1.5) / (1 + 1.5 * a), THREE);
  return poly(-1 / a, PIO2);
};
const atanRight = (x, y) => {
  if (y < x * 0.4375) {
    if (y < x * 2 ** -28) return y / x;
    const inv = 1 / x, q = y * inv, p = q * x;
    return poly(q, [0, ((y - p) - productError(q, x, p)) * inv * (1 - q * q)]);
  }
  if (y < x * 0.6875) return poly((2 * y - x) / (2 * x + y), HALF);
  if (y < x * 1.1875) return poly((y - x) / (x + y), PIO4);
  if (y < x * 2.4375) return poly(((y - x) - 0.5 * x) / (x + 1.5 * y), THREE);
  return poly(-x / y, PIO2);
};
/** For the sine and the cosine of an angle: no zero x, no infinity. */
export function atan2(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y);
  let a;
  if (x > 0) a = atanRight(ax, ay);
  else if (ay > ax) a = PIO2[0] + (atan(ax / ay) + PIO2[1]);
  else a = Math.PI - (atan(ay / ax) - 2 * PIO2[1]);
  return y < 0 || Object.is(y, -0) ? -a : a;
}
