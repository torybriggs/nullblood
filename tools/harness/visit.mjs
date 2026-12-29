// `tools/phone --replay`: plays the visit of a person again on this Mac, tick by tick, with the build that ran on the phone.
// 1. With no picture: the state after each row must have the hash that the phone sent. If not, this tells after which row it goes away.
// 2. In WebKit at the size of the phone: it draws the last 2 s before each row, and gives the mean GPU time of each pass beside the phone.
// The rules do not read a clock, so the state is exact. The picture is not: the view follows the time between two frames.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { root } from '../lib/files.mjs'
import { servePages } from '../lib/pages.mjs'
import { withSafari } from '../lib/safari.mjs'
import { buildOf, local, mainCheckout, readVisit } from '../lib/visits.mjs'
import { changes } from './replay.mjs'
import { nodeGame, underGPU } from './run.mjs'

/** Ticks with a picture before each row. The first quarter only warms the view. */
const DRAWN = 120

/** Goes through the visit with no picture. `stop(row, sim)` runs at each row that has all its inputs. */
export function walk({ rows, events }, sim, stop) {
  let at = 0, next = 0
  const go = (tick) => { if (tick > at) { sim.step(tick - at); at = tick } }
  for (const row of rows) {
    if (row.inputs === undefined) continue
    if (row.cut || row.inputs > events.length) return
    while (next < row.inputs) { const [tick, ...event] = events[next++]; go(tick); sim.step(0, [event]) }
    go(row.ticks)
    stop(row, sim)
  }
}

/** The rows with `same`, and what is different after the first one that is not. */
export async function check(visit, file) {
  const { begin } = visit
  const sim = await nodeGame({ game: begin.game, seed: begin.seed, quality: begin.quality, ...begin.start }, { file })
  const seen = []
  let first
  walk(visit, sim, (row) => {
    const hash = sim.hash(), same = hash === row.hash
    seen.push({ row, hash, same })
    if (!same && !first) first = { tick: row.ticks, changes: row.state ? changes(row.state, JSON.parse(sim.rawState())) : [] }
  })
  return { seen, first }
}

/** Runs in the page: the events before a tick with no picture, then the last ticks with one. */
const play = `
  const at = () => nullblood.perf().ticks
  window.go = (events, tick) => { for (const [t, ...event] of events) { if (t > at()) nullblood.step(t - at()); nullblood.step(0, [event]) } if (tick > at()) nullblood.step(tick - at()) }
  window.show = async (events, tick) => {
    let i = 0, n = 0
    const from = at(), warm = from + (tick - from) / 4
    while (at() < tick) {
      const now = []
      while (events[i]?.[0] <= at()) now.push(events[i++].slice(1))
      nullblood.step(1, now)
      nullblood.pace(16.6) // As in play: a scene that never had a frame time makes all of the sky light in each frame.
      nullblood.draw()
      if (++n % 4 === 0) await nullblood.idle()
      if (at() === Math.ceil(warm)) { await nullblood.idle(); nullblood.gpuMean() }
    }
    for (; i < events.length; i++) nullblood.step(0, [events[i].slice(1)])
    await nullblood.idle()
    await new Promise((r) => setTimeout(r, 20))
    const p = nullblood.perf()
    return { gpu: nullblood.gpuMean(), size: [p.sceneWidth, p.sceneHeight], skins: p.skins }
  }`

/** The GPU times of the rows `list` (numbers in `visit.rows`). The caller has the GPU. */
export async function measure(visit, file, list) {
  const { rows, events, begin } = visit, { game, seed, quality, scale, start } = begin
  const pages = await servePages((path) => (path.endsWith('/game.wasm') ? file : join(root, 'dist', path)))
  const out = []
  try {
    await withSafari(async (page) => {
      const screenAt = (count) => events.slice(0, count).findLast((e) => e[1] === 'screen')?.[2] ?? start.screen
      const size = ([w, h]) => page.size(Math.round(w / scale), Math.round(h / scale))
      await size(start.screen)
      await page.open(`${pages.base}/${game}/?paused&pace=0&seed=${seed}&quality=${quality}&scale=${scale}`)
      await page.run('while (!window.ready) await new Promise((r) => setTimeout(r, 20)); await ready; await nullblood.settled')
      await page.run(`${play}; nullblood.reset(${seed}, ${JSON.stringify(start)})`)
      let done = 0
      for (const i of list) {
        const row = rows[i], from = row.ticks - DRAWN
        const before = events.slice(done, row.inputs).filter((e) => e[0] < from), after = events.slice(done + before.length, row.inputs)
        await page.run(`go(${JSON.stringify(before)}, ${Math.max(0, from)})`)
        await size(screenAt(row.inputs))
        await page.run('for (let i = 0; i < 9; i++) await new Promise(requestAnimationFrame); nullblood.fit()')
        // The size control of the phone had another size. A game with the knob \`scale\` can draw that one.
        const [width] = screenAt(row.inputs)
        await page.run(`if (nullblood.state().tune.scale) nullblood.tune('scale', ${row.sceneWidth / width})
          for (let i = 0; i < 6; i++) { nullblood.draw(); await nullblood.idle(); await nullblood.settled }`)
        out.push({ i, ...await page.run(`return show(${JSON.stringify(after)}, ${row.ticks})`) })
        await page.run("if (nullblood.state().tune.scale) nullblood.tune('scale', 0)")
        done = row.inputs
      }
      const errors = await page.run('return [...nullblood.errors]')
      if (errors.length) throw Error(errors.join('\n'))
    }, 100)
  } finally { pages.close() }
  return out
}

/** The build of the visit, and if the code of now has the same rules. */
export function files(visit, dir) {
  const { game, build } = visit.begin, now = join(root, 'dist', game, 'game.wasm')
  const then = buildOf(game, build, dir)
  return { then, now: existsSync(now) ? now : undefined, moved: !then || !existsSync(now) || !readFileSync(then).equals(readFileSync(now)) }
}

const fixed = (x, digits = 1) => (Number.isFinite(x) ? x.toFixed(digits) : '-')
const seconds = (row) => `${Math.round(row.playMinutes * 60)} s`
/** Rows of one GPU job: it stays below a minute. */
const JOB = 6

/** The command. `o`: `dir`, `rules`, `now`, and `inside` for the part that has the GPU. */
export async function replay(id, o) {
  const dir = o.dir ? resolve(o.dir) : join(mainCheckout(), 'captures/telemetry')
  const stop = (text) => { console.error(`tools/phone: ${text}`); return 2 }
  const visit = readVisit(dir, id)
  if (!visit) return stop(id ? `no visit ${id} in ${dir}` : `no visit with inputs in ${dir}`)
  const { rows, events, begin, sent, cut, session } = visit
  if (!begin) return stop(`the visit ${session} has no inputs from its start, so it cannot be played again. Visits have them after 2026-12-28`)
  const { then, now, moved } = files(visit, dir)
  const file = o.now ? now : then
  if (!file) return stop(o.now ? `run tools/build ${begin.game} first` : `the build ${begin.build.slice(0, 12)} of this visit is gone. --now uses the build of dist, which can have other rules`)
  if (o.inside) {
    await underGPU()
    console.log(JSON.stringify(await measure(visit, file, JSON.parse(o.inside))))
    return 0
  }

  console.log(`Visit ${session.slice(0, 8)}, ${begin.game}, ${local(rows[0].time)}, ${seconds(rows.at(-1))}, ${events.length} inputs, build ${begin.build.slice(0, 12)}`)
  console.log(rows[0].env.browser)
  if (events.length < sent) console.log(`${sent - events.length} inputs are lost: the visit goes to tick ${events.at(-1)?.[0] ?? 0} only`)
  if (cut) console.log('The visit was longer than the log: its end is not here')
  const { seen, first } = await check(visit, file)
  if (first) console.log(`NOT THE SAME after tick ${first.tick}: ${first.changes.join(', ')}`)
  else if (seen.length) console.log(`The same state at each of ${seen.length} rows`)
  if (moved && then && now) {
    const other = await check(visit, now)
    console.log(other.first ? `The build of now has other rules: it goes away before tick ${other.first.tick}. This replay uses the build of the ${o.now ? 'present' : 'visit'}` : 'The build of now has the same rules. --now shows its times')
  }
  if (!seen.length) return stop('no row has all its inputs, so nothing was compared')
  const code = first || events.length < sent ? 1 : 0
  if (o.rules) return code

  const list = seen.map(({ row }) => rows.indexOf(row)), mac = []
  for (let i = 0; i < list.length; i += JOB) {
    const { stdout } = await promisify(execFile)(process.execPath, [join(root, 'tools/phone'), '--replay', session, '--dir', dir, ...(o.now ? ['--now'] : []), '--inside', JSON.stringify(list.slice(i, i + JOB))], { maxBuffer: 64 << 20 })
    mac.push(...JSON.parse(stdout.trim().split('\n').at(-1)))
  }
  const passes = [...new Set(mac.flatMap((m) => Object.keys(m.gpu.ms)))].filter((p) => p !== 'total' && mac.some((m) => m.gpu.ms[p] >= 0.05))
  const lines = [['at', 'device', 'frame p50', 'GPU', ...passes, '3D size', 'bodies', 'place']]
  for (const m of mac) {
    const row = rows[m.i], phone = row.gpuMeanMs?.ms ?? {}, s = row.state ?? {}
    const place = Object.entries(s).filter(([, v]) => typeof v !== 'object').slice(0, 7).map(([k, v]) => `${k} ${typeof v === 'number' ? Math.round(v * 10) / 10 : v}`).join(' ')
    lines.push([seconds(row), 'visit', fixed(row.frameMs?.p50), fixed(phone.total), ...passes.map((p) => fixed(phone[p])), `${row.sceneWidth}x${row.sceneHeight}`, row.skins ?? '-', place])
    lines.push(['', 'Mac', '', fixed(m.gpu.ms.total), ...passes.map((p) => fixed(m.gpu.ms[p])), m.size.join('x'), m.skins ?? '-', ''])
  }
  const width = lines[0].map((_, i) => Math.max(...lines.map((l) => `${l[i]}`.length)))
  console.log()
  for (const l of lines) console.log(l.map((c, i) => (i === l.length - 1 ? c : `${c}`.padStart(width[i]))).join('  '))
  console.log(`\nms, mean of each pass. The visit: the 10 s before the row. The Mac: the last ${DRAWN * 3 / 4} ticks of them, alone on the GPU. The clock of a phone GPU follows the load, so compare the parts of one row, not only the sums.`)
  return code
}
