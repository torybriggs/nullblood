// The target scenes have fixed loads. The lab limits help find regressions in other games.
const owners = {
  bench3d: '3D', lab3d: '3D', lab2d: '2D', labpost: 'Post', labfx: 'Particles', labphys: 'Physics',
  spin: 'Harness', knell: 'Knell', gilt: 'Gilt', myriad: 'Myriad', smelt: 'S7', aurochs: 'S8', labfeel: 'Feel', labaudio: 'Audio',
}

export function target(ref, metric) {
  const { scene, variant, n } = ref
  if (scene === 'physics') return
  const lab = variant === 'lab'
  if (metric === 'CPU p50 ms' && scene === 'S3' && n === 10000) return 4
  if (metric === 'CPU + queue wait p99 ms' && scene === 'S3' && n === 10000) return 6
  if (metric === 'simulation p99 ms') return { S7: 8, S8: 6 }[scene]
  if (metric === 'longest frame ms') return 16.7
  if (scene === 'S8') {
    if (metric === 'GPU total p99 ms') return 8
    if (metric === 'GPU objects peak MB') return 300
    if (metric === 'first frame br bytes') return 300000
    if (metric === 'animals') return 20000
    if (metric === 'grass blades') return 500000
  }
  if (metric === 'cells that move') return 250000
  if (metric === 'GPU radiance p99 ms') return 3
  if (metric === 'serial p99 ms') return !lab && (scene === 'S2' || scene === 'S4') ? 10 : 16.7
  if (metric === 'GPU total p99 ms' && (scene === 'S5' || lab)) return 8
  if (metric === 'first frame br bytes' && scene === 'S0') return 150000
  if (metric === 'first frame ms' && (scene === 'S0' || lab)) return 300
  if (metric === 'PNG ms') return 100
  if (metric === 'equal hashes / 100') return 100
  if (metric === 'ticks/s' && (scene === 'S6' || lab)) return 6000
  if (metric === 'wasm alloc B/frame' && (['S5', 'S6', 'S7', 'S8'].includes(scene) || lab)) return 0
}

export function verdict(ref, metric, value) {
  const limit = target(ref, metric)
  const floor = ['ticks/s', 'equal hashes / 100', 'cells that move', 'animals', 'grass blades'].includes(metric)
  if (limit === undefined) return { label: '—' }
  const label = (floor ? '≥' : '≤') + limit.toLocaleString('en-US')
  return { label, missed: floor ? value < limit : value > limit }
}

export function gaps(groups) {
  let count = 0
  if (groups.some(g => g.busy)) console.log('Desktop measurements include runs on a busy machine.')
  for (const { ref, current, n } of groups) {
    const title = [ref.scene, ref.game, ref.variant, ref.n, ref.commit.slice(0, 7)].join(' ')
    const owner = owners[ref.game] ?? ref.game
    if (!n) {
      console.log(title, '| run | complete |', ref.status === 'absent' ? ref.error : 'did not finish', '|', owner)
      count++
    }
    for (const [metric, value] of Object.entries(current)) {
      const { label, missed } = verdict(ref, metric, value)
      if (!missed) continue
      console.log(title, '|', metric, '|', label, '|', +value.toFixed(4), '|', owner, n < 3 ? '(smoke)' : '')
      count++
    }
  }
  if (!count) console.log(groups.length ? 'No gaps in measured targets.' : 'No measurements.')
}
