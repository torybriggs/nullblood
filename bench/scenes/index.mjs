// Keep labs distinct from target scenes. Compare only the same variant and count.
const labs = {
  spin: ['S0', '30 right; 30 left+jump'],
  lab2d: ['S6'],
  lab3d: ['S5'],
  labpost: ['S5'],
  myriad: ['S2', '90 hold .55,.4; 120 hold .75,.6'],
  knell: ['S6', '1 strike; 3000 auto=1'],
  physics: ['physics'],
}

const cases = {
  S0: ['bench3d', 'cube', 1],
  S1: ['lab2d', 'sprites', 200000, '1 KeyB'],
  S2: ['labfx', 'particles', 1000000, '90 hold .55,.4; 120 hold .75,.6'],
  S3: ['bench3d', 'separate', 10000, '1 Digit2'],
  S4: ['bench3d', 'instances', 100000, '1 Digit4+KeyI'],
  S5: ['gilt', 'showcase', 1],
  S6: ['knell', 'game', 1, labs.knell[1]],
  S7: ['smelt', 'world', 1024 * 1024],
  S8: ['aurochs', 'land', 20000],
}

/**
 * The two large simulations, Smelt (S7) and Aurochs (S8). The knob `bench` starts the worst moment, which holds for 2,000 ticks.
 * `counts` has the count of each value of that knob. `rivals` has the same rules in other languages. `js` is plain JavaScript:
 * `open(seed, size, waves)` with `waves` from the game state, `step()` and `hash()`, which must be equal to `digest` in the game
 * state. `free` is faster JavaScript with its own rounding, so it has a different digest. `c` is C with WebAssembly SIMD and the
 * digest of the game. `holds` checks the state at the end of the measurement.
 */
const stretch = {
  S7: { counts: [1024 * 1024, 4096 * 1024], rivals: { js: 'bench/scenes/s7_fast.js', c: 'bench/smelt/planes.c' }, size: (c) => c.bench, holds: (s, first, n) => s.cells === n && s.moved > 0 },
  S8: { counts: [20000, 100000], rivals: { js: 'bench/scenes/s8.js', free: 'bench/scenes/s8_fast.js', c: 'bench/herd/herd.c' }, size: (c) => c.n, holds: (s, first, n) => s.animals === n && s.made > first.made },
}
export const holds = (c, state, first) => stretch[c.scene].holds(state, first, c.n)

export function scenes(args, count, suite = 'all') {
  if (suite === 'labs' && args.length) throw Error('use --labs without a scene name')
  if (count && (args.length !== 1 || !['S1', 'S3', 'S4', 'S7', 'S8'].includes(args[0]))) throw Error('use --n with S1, S3, S4, S7 or S8')
  const jobs = []
  const fixedNames = Object.keys(cases)
  const extras = Object.keys(labs).filter(g => g !== 'knell')
  const names = args.length ? args : suite === 'labs' ? extras : suite === 'final' ? fixedNames : [...fixedNames, ...extras]
  for (const name of names) {
    const fixed = Object.hasOwn(cases, name)
    if (!fixed && !/^\w+$/.test(name)) throw Error('invalid game name')
    const [id, input] = Object.hasOwn(labs, name) ? labs[name] : ['S6']
    const [game, variant, standard, play = ''] = fixed ? cases[name] : [name, 'lab', 1, input]
    const scene = fixed ? name : id
    const [width, height] = ['S5', 'S7', 'S8'].includes(scene) ? [2560, 1440] : [1280, 720]
    const c = { game, scene, variant, n: count || standard, play, seed: 1, width, height, scale: 1, quality: 2 }
    if (fixed && stretch[name]) {
      const { counts, rivals, size } = stretch[name]
      c.bench = counts.indexOf(c.n) + 1
      if (!c.bench) throw Error('use --n ' + counts.join(' or '))
      c.rules = rivals
      c.size = size(c)
    }
    if (scene === 'S1') {
      if (![200000, 1000000].includes(c.n)) throw Error('use --n 200000 or 1000000')
      if (c.n === 1000000) c.play = '1 KeyM'
    }
    if (name === 'S3' || name === 'S4') {
      const digit = [1, 1000, 10000, 20000, 100000].indexOf(c.n)
      if (digit < 1) throw Error('use --n 1000, 10000, 20000 or 100000')
      c.play = '1 Digit' + digit + (name === 'S4' ? '+KeyI' : '')
    }
    jobs.push(c)
    if (name === 'S3' && !count) jobs.push({ ...c, n: 20000, play: '1 Digit3' }, { ...c, n: 100000, play: '1 Digit4' })
  }
  return jobs
}
