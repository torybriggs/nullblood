// Runs unchanged in Node and in Chrome.
import { SCENES, overlap, moved } from './scenes.js'
import { nullblood, rapier, jolt } from './engines.js'

const TICKS = 600, REST = 480
const mean = xs => xs.reduce((a,b) => a+b,0)/xs.length

/// One run. `ms` has the time of each step.
function run(engine,scene,setup,check) {
  const w = engine.open(scene,setup)
  const start = w.poses(), row = { ms: [] }
  let deep = 0, deep99 = 0, before
  for (let t = 0; t < TICKS; t++) {
    const a = performance.now()
    w.step()
    row.ms.push(performance.now()-a)
    if (!check) continue
    if (t === REST) before = w.poses()
    if (t%20 === 19) {
      const o = overlap(scene,w.poses())
      deep = Math.max(deep,o.max)
      if (t >= REST) deep99 = Math.max(deep99,o.p99)
    }
  }
  if (check) {
    const end = w.poses()
    Object.assign(row,{ deep, deep99, drift: moved(start,end).max, creep: moved(before,end).mean, awake: w.awake?.() })
    if (!end.every(Number.isFinite)) throw Error('NaN')
  }
  w.close?.()
  return row
}

/// Two uses. `check`: one run of each case with the quality checks, and no times. Else: times only, no checks.
export async function suite({ now, before, R, J, rounds = 3, only, counts = [1000,4000], sleeps = [false,true], steps = [4], check }) {
  await R?.init()
  const makers = {
    ...(now && { 'Nullblood': nullblood(now,'rigid_') }), ...(before && { 'Nullblood before': nullblood(before,'phys_') }),
    ...(R && { 'Rapier SIMD': rapier(R) }), ...(J && { 'Jolt': jolt(await J()) })
  }
  // One row for each engine and number of solver steps.
  const engines = Object.fromEntries(Object.entries(makers).flatMap(([name,engine]) => steps.map(n => [`${name} ${n}`,{ name, engine, steps:n }])))
  const rows = []
  for (const name of Object.keys(SCENES)) for (const n of counts) for (const sleep of sleeps) {
    if (only && !`${name} ${n} ${sleep}`.includes(only)) continue
    const scene = SCENES[name](n), found = new Map
    for (let r = 0; r < (check ? 1 : rounds); r++) for (const e of Object.keys(engines).sort(() => Math.random()-.5)) {
      if (engines[e].name === 'Nullblood before' && sleep) continue
      let row
      try { row = run(engines[e].engine,scene,{ sleep, steps:engines[e].steps },check) } catch (x) { row = { fault: String(x.message).slice(0,40) } }
      found.set(e,[...(found.get(e) ?? []),row])
    }
    for (const [key,all] of found) {
      const { name:engine, steps } = engines[key]
      const fault = all.find(r => r.fault)
      if (fault) { rows.push({ scene:name, n, sleep, engine, steps, ...fault }); continue }
      // Each round does the same work in tick t. The fastest round has the least noise from other programs.
      const ms = all[0].ms.map((_,t) => Math.min(...all.map(r => r.ms[t])))
      const { ms:_, ...quality } = all[0]
      rows.push({ scene:name, n, sleep, engine, steps, ...quality,
        ...(!check && { move:mean(ms.slice(0,240)), rest:mean(ms.slice(REST)), worst:Math.max(...ms) }) })
    }
  }
  return rows
}

/// Join the times and the checks of the same case.
export function join(times,checks) {
  const id = r => `${r.scene} ${r.n} ${r.sleep} ${r.engine} ${r.steps ?? 4}`, known = new Map(checks.map(r => [id(r),r]))
  const order = ['Nullblood','Nullblood before','Rapier SIMD','Jolt']
  return times.map(r => ({ ...known.get(id(r)), ...r })).sort((a,b) => b.scene.localeCompare(a.scene) || a.n-b.n || a.sleep-b.sleep || order.indexOf(a.engine)-order.indexOf(b.engine) || a.steps-b.steps)
}

/// Nullblood and Rapier: small steps, each with one pass with springs and one pass without. Jolt: velocity + position passes in one step.
/// The old solver makes one step with its own number of passes.
const STEPS = { 'Nullblood': n => `${n} × (1 + 1)`, 'Rapier SIMD': n => `${n} × (1 + 1)`, 'Jolt': () => '10 + 2', 'Nullblood before': () => '10' }

export function table(rows) {
  const f = (x,d) => x === undefined || Number.isNaN(x) ? '–' : x.toFixed(d)
  return ['| Scene | Bodies | Sleep | Engine | Solver steps | Moving ms | Rest ms | Worst ms | Overlap max mm | Overlap p99 at rest mm | Drift mm | Creep in 2 s mm |',
    '| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map(r => `| ${r.scene} | ${r.n} | ${r.sleep ? 'on' : 'off'} | ${r.engine} | ${STEPS[r.engine]?.(r.steps ?? 4) ?? r.steps} | ${r.fault ?? f(r.move,2)} | ${f(r.rest,2)} | ${f(r.worst,1)} | ${f(r.deep*1e3,1)} | ${f(r.deep99*1e3,1)} | ${r.scene === 'stacks' ? f(r.drift*1e3,1) : '–'} | ${f(r.creep*1e3,2)} |`)].join('\n')
}
