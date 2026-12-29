import { verdict } from './targets.mjs'
import { samples, reference } from './phone.mjs'

export const fmt = x => Number.isFinite(x) ? x >= 1000 ? Math.round(x).toLocaleString('en-US') : +x.toFixed(4) : '—'
function median(xs) {
  const list = xs.filter(Number.isFinite).sort((a, b) => a - b)
  return (list[Math.floor((list.length - 1) / 2)] + list[Math.floor(list.length / 2)]) / 2
}
const print = (...cells) => console.log(cells.map((c, i) => String(c).padEnd(i ? 13 : 35)).join(' ').trimEnd())
export function phone(roots) {
  const rows = samples(roots)
  print('Device UTC / game', 'quality', 'frame p99', 'CPU p99', 'GPU ms', 'minutes', 'errors')
  for (const row of rows) {
    const d = row.data ?? row
    const env = d.env ?? {}
    if (!d.frameMs && !d.cpuMs && !d.gpuPassMs && !d.gpuMs && row.status !== 'fail') continue
    print(`${row.time?.slice(0, 19)} ${row.target ?? env.game}`, row.quality ?? env.quality ?? '—',
      fmt(d.frameMs?.p99), fmt(d.cpuMs?.p99), fmt(d.gpuPassMs?.total?.p99 ?? d.gpuMs?.total),
      fmt(env.playMinutes ?? d.playMinutes ?? (row.sinceStartMs / 60000)), row.errors?.length ?? 0)
  }
  console.log('Live GPU time is the last sample. Benchmark GPU time is p99. Times in ms.')
  const { games, label } = reference(rows)
  if (!games) return
  console.log(label + '. GPU work is the median GPU time divided by the calibration time.')
  print('Phone, latest main plan', 'runs', 'frame p99', 'CPU p99', 'GPU p99', 'GPU work', 'ticks/s')
  for (const [name, runs] of games) {
    const v = values(runs)
    print(name, runs.length + (runs.length < 3 ? ' smoke' : ''), ...['interval p99 ms','CPU p99 ms','GPU total p99 ms','GPU work ratio','ticks/s'].map(k => fmt(v[k])))
  }
}

function metrics(run) {
  // The desktop sends frames with no wait, so a high value there can be the wait for a full GPU queue.
  const queued = run.source === 'headless'
  const data = {
    'CPU p50 ms': run.cpuMs?.p50, [queued ? 'CPU + queue wait p99 ms' : 'CPU p99 ms']: run.cpuMs?.p99,
    'GPU work ratio': run.gpuPassMs?.total?.p50 / run.calibrationMs?.p50,
    'serial + timers p99 ms': run.timedSerialMs?.p99,
    ...(run.race && {
      'simulation p50 ms': run.stepMs?.p50, 'simulation p99 ms': run.stepMs?.p99, 'longest frame ms': run.serialMs?.max,
      'GPU objects peak MB': run.gpuPeakBytes / 2 ** 20, 'cells that move': run.load?.moved, 'animals': run.load?.animals, 'grass blades': run.load?.grass,
      'step, Blood p99 ms': run.race.blood.p99, 'step, plain JS p99 ms': run.race.js.p99, 'JS / Blood p50': run.race.js.p50 / run.race.blood.p50,
      'step, C p99 ms': run.race.c?.p99, 'C / Blood p50': run.race.c?.p50 / run.race.blood.p50,
    }),
    'serial p50 ms': run.serialMs?.p50, [queued ? 'interval + queue wait p99 ms' : 'interval p99 ms']: run.frameMs?.p99, 'serial p99 ms': run.serialMs?.p99,
    ...Object.fromEntries(Object.entries(run.gpuPassMs ?? {}).map(([name, pct]) => ['GPU ' + name + ' p99 ms', pct.p99])),
    'first frame br bytes': run.brotliBytes, 'wasm br bytes': run.wasmBrotliBytes,
    'late audio br bytes': run.audioBrotliBytes, 'total code br bytes': run.totalBrotliBytes,
    'first frame ms': run.firstFrameMs, 'PNG ms': run.screenshotMs, 'ticks/s': run.stepsPerSecond,
    'equal hashes / 100': run.determinism?.same, 'wasm alloc B/frame': run.allocBytesPerFrame?.wasm,
    'wasm growth B/frame': run.heapGrowthBytesPerFrame?.wasm, 'JS growth B/frame': run.heapGrowthBytesPerFrame?.js,
  }
  return Object.keys(data).filter(k => Number.isFinite(data[k])).map(k => [k, data[k]])
}

function values(runs) {
  const rows = {}
  for (const run of runs.filter(r => r.status === 'ok')) {
    for (const [key, value] of metrics(run)) {
      const list = rows[key] ??= []
      if (key === 'first frame ms' && run.starts) list.push(...run.starts)
      else list.push(value)
    }
  }
  return Object.fromEntries(Object.entries(rows).map(([key, list]) => [key, key === 'longest frame ms' ? Math.max(...list) : median(list)]))
}

export function key(r) {
  // Knell used this same script as a lab before S6 was part of the default set.
  const variant = r.game === 'knell' && r.scene === 'S6' ? 'game' : r.variant
  return [r.game, r.scene, variant, r.n, r.seed, r.env.machine, r.env.width, r.env.height, r.env.scale, r.env.quality].join('/')
}

// Use the most recent matching set with three good runs. A smoke check cannot replace it.
export function latest(history) {
  const set = history.flat().map(r => r.finalSet).filter(Boolean).sort().at(-1)
  if (set) return history.flat().filter(r => r.finalSet === set)
  const seen = new Map()
  for (const rows of history) {
    for (const [id, runs] of Object.entries(Object.groupBy(rows, key))) {
      const good = runs.filter(r => r.status === 'ok' && !r.dirty)
      const previous = seen.get(id)
      if (!previous || (previous.filter(r => r.status === 'ok' && !r.dirty).length < 3 && good.length >= 3)) seen.set(id, runs)
    }
  }
  return [...seen.values()].flat()
}

function range(xs) {
  const sorted = xs.filter(Number.isFinite).sort((a, b) => a - b)
  if (!sorted.length) return '—'
  return sorted[0] === sorted.at(-1) ? String(sorted[0]) : sorted[0] + '–' + sorted.at(-1)
}

function timing(runs, select = r => r.serialMs) {
  const good = runs.filter(r => r.status === 'ok').map(select).filter(t => t && t.n >= 20)
  const n = range(good.map(t => t.n))
  const ms = median(good.map(t => t.p99))
  const label = Number.isFinite(ms) ? fmt(ms) + ' (' + n + ')' : runs.some(r => r.status === 'dnf') ? 'DNF' : '—'
  return { ms, n, label: good.length > 0 && good.length < 3 ? label + ' smoke' : label }
}

export function pairs(groups) {
  const tables = []
  for (const [scene, names] of [['S3', ['Mesh', 'BatchedMesh', 'InstancedMesh']], ['S4', ['InstancedMesh']], ['S1', ['Sprite', 'ParticleContainer']]]) {
    const rows = groups.filter(g => g.ref.scene === scene && g.ref.rivals && g.ref.serialReadback === false).map(g => [
      scene + ' × ' + fmt(g.ref.n), g.times.Nullblood.label, g.times.default.label, g.times.gpu.label, ...names.map(name => g.times[name]?.label ?? '—'), g.load,
    ])
    if (rows.length) tables.push({ header: ['Scene', 'Nullblood off', 'Default', 'GPU', ...names, 'Load / cores'], rows })
  }
  return tables
}

/** One step of a stretch game in Blood, in plain JavaScript with typed arrays and in C with SIMD. All ran in the same page. `fastest` says if the JavaScript has its own rounding. */
export function races(groups) {
  const rows = groups.filter(g => g.ref.race).map(g => {
    const side = (name) => timing(g.runs, r => r.race?.[name])
    const ratio = (name, p) => { const all = g.runs.filter(r => r.race?.[name]).map(r => r.race[name][p] / r.race.blood[p]); return all.length ? String(fmt(median(all))) : '—' }
    return [g.ref.scene + ' × ' + fmt(g.ref.n), side('blood').label, side('js').label, g.ref.race.c ? side('c').label : '—', g.ref.race.fastest, ratio('js', 'p50'), ratio('js', 'p99'), ratio('c', 'p50'), g.load]
  })
  return rows.length ? { header: ['Scene', 'Blood', 'Fastest JS', 'C', 'JS digest', 'JS / Blood p50', 'JS / Blood p99', 'C / Blood p50', 'Load / cores'], rows } : undefined
}

export function summary(rows, history, roots) {
  const { games, label } = reference(samples(roots))
  const groups = []
  for (const [id, runs] of Object.entries(Object.groupBy(rows, key))) {
    const ref = runs[0]
    const prev = history.find(batch => batch.some(r => r.commit !== ref.commit && r.time < ref.time &&
      key(r) === id && r.status === 'ok' && !r.smoke && !r.dirty))?.filter(r => key(r) === id) ?? []
    const device = (ref.variant === 'lab' || ['S5', 'S6', 'S7', 'S8'].includes(ref.scene)) && games?.get(ref.game) || []
    const n = runs.filter(r => r.status === 'ok').length
    const all = runs.flatMap(r => [r, ...Object.values(r.rivals ?? {})])
    const loads = all.map(r => r.loadAvg && +r.loadAvg[0].toFixed(1))
    const load = ref.cores ? range(loads) + ' / ' + ref.cores : '—'
    const busy = all.some(r => r.busy !== false)
    const times = {
      Nullblood: timing(runs), default: timing(runs, r => r.timedSerialMs), gpu: timing(runs, r => r.gpuPassMs?.total),
    }
    for (const name of Object.keys(ref.rivals ?? {})) times[name] = timing(runs.map(r => r.rivals?.[name]).filter(Boolean))
    const frames = { CPU: range(runs.map(r => r.cpuMs?.n)), serial: times.Nullblood.n, GPU: range(runs.map(r => r.gpuPassMs?.total?.n)) }
    groups.push({ ref, runs, n, total: runs.length, current: values(runs), last: values(prev), times, frames, busy, load,
      prior: prev[0]?.commit.slice(0, 7), phone: values(device), phoneRuns: device.length })
  }
  groups.sort((a, b) => a.ref.scene.localeCompare(b.ref.scene) || a.ref.n - b.ref.n)
  const devices = Array.from(games ?? [], ([game, runs]) => ({ game, n: runs.length, values: values(runs) }))
  return { label, groups, devices }
}

export function show({ label, groups }) {
  if (label) console.log(label + '. Phone values use the phone plan. Desktop ticks/s use Node.')
  for (const { header, rows } of pairs(groups)) {
    console.log('\nSerial p99 ms (frames). One GPU lock per round. Load is the one-minute average.')
    console.log('Nullblood off uses readback=0 to match the rivals. The second pass gives default serial p99 and GPU p99.')
    for (const row of [header, ...rows]) console.log(row.map(v => v.padEnd(21)).join(' ').trimEnd())
  }
  const kernels = races(groups)
  if (kernels) {
    console.log('\nOne simulation step at the worst moment, p99 ms (steps). Blood, the fastest plain JavaScript and C with SIMD change turns in one page. C and the JavaScript with the same digest prove equal work.')
    for (const row of [kernels.header, ...kernels.rows]) console.log(row.map(v => v.padEnd(21)).join(' ').trimEnd())
  }
  for (const { ref, n, total, prior, current, last, phone, phoneRuns, frames, busy, load } of groups) {
    if (ref.status === 'absent') { console.log(`\n${ref.scene} ${ref.variant} n=${ref.n} · ${ref.error}`); continue }
    const lock = ref.game === 'physics' ? 'CPU only' : ref.gpuExclusive ? 'exclusive GPU' : 'unverified lock'
    const size = ref.env.width ? ref.env.width + '×' + ref.env.height : 'Node'
    console.log(`\n${ref.scene} ${ref.game} ${ref.variant} n=${ref.n} ${size} · ${n}/${total} runs · ${lock} · ${ref.commit.slice(0, 7)}` +
      (ref.dirty ? '+' : '') + (prior ? ' · last ' + prior : '') + (busy ? ' · busy machine' : '') + ' · load ' + load)
    console.log(`Samples per run · CPU ${frames.CPU} · serial ${frames.serial} · GPU ${frames.GPU}`)
    print(n < 3 ? 'Smoke only' : 'Median', 'Target', 'Value', 'Last', 'Change', phoneRuns > 0 && phoneRuns < 3 ? 'Phone smoke' : 'Phone')
    for (const [metric, value] of Object.entries(current)) {
      const old = last[metric]
      const change = old > 0 ? ((value - old) * 100 / old).toFixed(1) + '%' : '—'
      print(metric, verdict(ref, metric, value).label, fmt(value), fmt(old), change, fmt(phone[metric]))
    }
  }
  console.log('\nLab limits are references. Only the specified scene and count test a target.')
}
