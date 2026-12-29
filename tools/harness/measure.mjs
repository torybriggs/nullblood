// One case under tools/gpu. The parent waits outside the lock.
import { existsSync, readFileSync } from 'node:fs'
import { cpus, loadavg } from 'node:os'
import { openGame, UNLIMITED } from '../lib/browser.mjs'
import { gpuLock } from '../lib/os.mjs'
import { measure } from '../../bench/scenes/measure.mjs'
import { race } from '../../bench/scenes/race.mjs'
import { openRival, rivals } from '../../bench/rivals/paired.mjs'
import { inputs } from './script.mjs'
import { underGPU } from './run.mjs'

await underGPU()
function checkLock() {
  const dir = gpuLock()
  const owner = readFileSync(dir + '/pid', 'utf8').trim()
  if (existsSync(dir + '/share') || owner !== process.env.ICHOR_GPU_PID) throw Error('score needs an exclusive GPU lock')
}
checkLock()
const job = JSON.parse(process.argv[2])
// `tune` sets knobs, for example {"weather":1}.
const { game, width, height, quality, scale, seed, bench, extraStarts, runs = 1, tune = {} } = job
const flags = [...UNLIMITED, '--enable-precise-memory-info']
const events = inputs(job)
const query = `paused&quality=${quality}&scale=${scale}&seed=${seed}`
// The counter of the phone page.
const init = bench && `{ ${readFileSync(new URL('../../site/bench/memory.js', import.meta.url), 'utf8').replace(/^export /gm, '')}\nwindow.gpuMemory = trackMemory(window) }`
const rules = bench && Object.fromEntries(Object.entries(job.rules).map(([name, f]) => [name, readFileSync(f, name === 'c' ? 'base64' : 'utf8')]))
const names = job.final ? rivals(job) : []
const separate = names.length && job.separateTimers
const start = performance.now()
const timeout = setTimeout(() => { console.error('GPU group limit'); process.exit(1) }, names.length ? 61000 : 39000)

async function run(name, firstOnly = false) {
  const ours = name === 'Nullblood'
  const loadAvg = loadavg(), cores = cpus().length
  const meta = { loadAvg, cores, time: new Date().toISOString(), busy: !job.full || loadAvg[0] >= cores }
  const t = performance.now()
  // Use the same limits for all engines. Cap a stalled first frame separately
  // so that the other engines can finish in this lock.
  const controller = new AbortController()
  const timeout = Promise.withResolvers()
  let close, stage = 'startup', deadline = names.length ? 6000 : bench ? 30000 : 20000
  function expire() {
    console.error(`${name} case limit of ${deadline} ms`)
    timeout.reject(Error(`case limit of ${deadline} ms during ${stage}`))
    controller.abort()
    if (ours) close?.()
  }
  let limit = setTimeout(expire, deadline)
  async function sample() {
    const session = ours
      ? await openGame(game, { size: [width, height], flags, limit: deadline, init, query: separate ? query + '&readback=0' : query })
      : await openRival(name, job.n, flags, controller.signal)
    const { page, errors, browser } = session
    close = session.close ?? (() => browser.close())
    controller.signal.throwIfAborted()
    if (names.length) await page.exposeFunction('benchPhase', phase => {
      clearTimeout(limit)
      stage = phase
      deadline = phase === 'warm-up' ? 5000 : 20000
      limit = setTimeout(expire, phase === 'warm-up' ? deadline : deadline - (performance.now() - t))
    })
    const knobs = () => page.evaluate(all => { for (const [name, value] of Object.entries(all)) window.nullblood.tune(name, value) }, tune)
    if (ours) await knobs()
    const data = await page.evaluate(measure, { events: ours ? events : [], firstOnly, limit: bench ? 4000 : 6000 })
    if (bench) data.race = await page.evaluate(race, { ...rules, seed, size: job.size, bench, rivalFirst: job.round % 2 === 1 })
    if (ours) errors.push(...await page.evaluate(() => nullblood.errors))
    if (ours && separate) {
      if (data.gpuPassMs.total) throw Error('GPU times still enabled in the comparison')
      clearTimeout(limit)
      stage = 'GPU timing'
      deadline = 12000
      limit = setTimeout(expire, deadline)
      const again = new URL(page.url())
      again.searchParams.set('readback', '1')
      await page.goto(again.href)
      await page.evaluate(() => window.ready)
      await knobs()
      const passStart = data.ticks - data.serialMs.n
      Object.assign(data, await page.evaluate(measure, { events, passStart }), { serialReadback: false })
      errors.push(...await page.evaluate(() => nullblood.errors))
    }
    if (errors.length) throw Error(errors[0])
    checkLock()
    if (firstOnly) return { ...meta, firstFrameMs: data }
    return { ...meta, ...data, durationMs: Math.ceil(performance.now() - t), browser: browser.version(), gpuExclusive: true, status: 'ok' }
  }
  try {
    // Closing a blocked renderer can itself block. The process handle in
    // openRival stops that browser independently of the page connection.
    return await Promise.race([sample().finally(() => {
      if (!controller.signal.aborted) return close?.()
    }), timeout.promise])
  } catch (e) {
    if (ours) throw e
    const error = controller.signal.aborted ? `case limit of ${deadline} ms during ${stage}` : e.message
    return { ...meta, status: 'dnf', error, gpuExclusive: true, durationMs: Math.ceil(performance.now() - t) }
  } finally {
    clearTimeout(limit)
  }
}

try {
  const batch = []
  if (names.length) {
    // A fresh Chrome process per engine, one lock per round. Reverse the order on alternate rounds.
    const order = ['Nullblood', ...names]
    if (job.round % 2) order.reverse()
    const peers = {}
    let row
    for (const name of order) {
      console.error(`${job.scene} ${job.n} ${name} starts at ${Math.round(performance.now() - start)} ms`)
      const sample = await run(name)
      if (name === 'Nullblood') row = sample
      else peers[name] = sample
    }
    checkLock()
    batch.push({ ...row, order, rivals: peers })
  } else do {
    const result = await run('Nullblood')
    result.starts = [result.firstFrameMs]
    result.startLoads = [result.loadAvg]
    if (!batch.length) for (let i = 0; i < extraStarts; i++) {
      const extra = await run('Nullblood', true)
      result.starts.push(extra.firstFrameMs)
      result.startLoads.push(extra.loadAvg)
      result.busy ||= extra.busy
    }
    batch.push(result)
  } while (batch.length < runs && performance.now() - start < 17000)
  process.stdout.write(JSON.stringify(batch) + '\n', () => process.exit())
} catch (error) { console.error(error.message); process.exitCode = 1 }
finally { clearTimeout(timeout) }
