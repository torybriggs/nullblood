/**
 * Runs in the game page. The step of the game against the same rules in other languages, from the same start.
 * The sides change turns each `BLOCK` steps, so the clock and the temperature are the same for all.
 * `js` and `c` must have the digest of the game. `free` is optional: faster JavaScript with its own rounding. Then `js`
 * only proves the digest in the warm-up, because it is slow and takes the time for samples.
 * `c` is a WebAssembly module in base64 and is optional.
 */
export async function race({ js, free, c, seed, size, bench, rivalFirst }) {
  const BLOCK = 20, WARM = 40, STEPS = 400, LIMIT = 5000
  const load = (source) => source && import('data:text/javascript,' + encodeURIComponent(source))
  const [exact, fast, module] = await Promise.all([load(js), load(free),
    c && WebAssembly.instantiate(Uint8Array.from(atob(c), (x) => x.charCodeAt(0)))])
  const simd = module?.instance.exports
  const { nullblood } = window
  nullblood.reset(seed)
  nullblood.tune('bench', bench)
  const { digest: before, waves } = nullblood.state()
  for (const rules of [exact, fast]) rules?.open(seed, size, waves)
  if (simd) exact.openC ? exact.openC(simd) : simd.open(seed, size)
  let sides = [['blood', () => nullblood.step(1)], ['exact', exact.step], ['free', fast?.step], ['c', simd?.step]]
    .filter(([, step]) => step).map(([name, step]) => ({ name, step, ms: [] }))
  if (rivalFirst) sides.reverse()
  let steps = 0
  const check = (name, side) => {
    const digest = String(nullblood.state().digest), other = String(side.hash() >>> 0)
    if (digest === String(before)) throw Error('the state has no `digest` that changes')
    if (digest !== other) throw Error(`after ${steps} steps Blood has ${digest}, but ${name} has ${other}`)
  }
  const run = (keep) => {
    for (const { step, ms } of sides) {
      for (let i = 0; i < BLOCK; i++) {
        const a = performance.now()
        step()
        if (keep) ms.push(performance.now() - a)
      }
    }
    steps += BLOCK
  }
  while (steps < WARM) run(false)
  check('plain JavaScript', exact)
  if (fast) sides = sides.filter((s) => s.name !== 'exact')
  const start = performance.now()
  do run(true); while (steps < WARM + STEPS && performance.now() - start < LIMIT)
  if (!fast) check('plain JavaScript', exact)
  if (simd) check('C', simd)
  const result = { steps, digest: String(nullblood.state().digest), fastest: fast ? 'own rounding' : 'same digest' }
  for (const { name, ms } of sides) {
    ms.sort((a, b) => a - b)
    const at = (p) => +ms[Math.floor(p * ms.length)].toFixed(5)
    result[name === 'exact' || name === 'free' ? 'js' : name] = { n: ms.length, p50: at(0.5), p99: at(0.99), max: +ms.at(-1).toFixed(5) }
  }
  return result
}
