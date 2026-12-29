// GPU time of the 3D games on the phone level, for one minute or less with the GPU alone:
//   tools/gpu node tools/harness/budget.mjs [GAME...] [--devices phone-large,phone-large-land] [--moments 2] [--rounds 2] [--query a=b]
// Each copy `dist/<game>-<name>` is a variant of `dist/<game>`. `--only .,before` selects them. The rounds alternate the
// variants, so that heat has the same effect on each. `--patches FILE.json` changes the shader text: { game: { name: [[from, to]] } }.
// `--paces 1,0.72` measures as in live play, with the 3D picture at these scales (`engine/gfx/pace.blood`).
// `busy` is the time of one frame when 8 follow each other with no wait. Compare this one: the GPU clock falls when
// a frame is light, so the times of the passes can be longer for less work. It includes the processor if that is slower.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { openGame, UNLIMITED } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { script } from './script.mjs'

/** The heaviest moments that the phone telemetry shows: the play and the tick at which the measurement starts. */
const MOMENTS = {
  spire: [['climb', 700], ['climb', 150]],
  gilt: [['win', 450], ['win', 1500]],
  thrift: [['break', 300], ['break', 60], ['more', 700]],
  aurochs: [['win', 300], ['win', 1500]],
  knell: [['touch', 600], ['touch', 1500]],
}
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
  devices: { type: 'string', default: 'phone-large' }, rounds: { type: 'string', default: '1' }, query: { type: 'string', default: '' },
  paces: { type: 'string', default: '' }, only: { type: 'string', default: '' }, moments: { type: 'string', default: '1' }, patches: { type: 'string', default: '' }, ms: { type: 'string', default: '900' }, batch: { type: 'string', default: '8' },
} })
const games = positionals.length ? positionals : Object.keys(MOMENTS)
const patches = o.patches ? JSON.parse(readFileSync(o.patches, 'utf8')) : {}

/** Runs before the page. Changes the text of each shader, to find what a part of it costs. */
const patched = (changes) => `{ const make = GPUDevice.prototype.createShaderModule, changes = ${JSON.stringify(changes)};
  GPUDevice.prototype.createShaderModule = function (d) { let code = d.code; for (const [from, to] of changes) code = code.replaceAll(from, to); return make.call(this, { ...d, code }) }
  if (changes.some(([from]) => from === '@hdr')) {
    const to = changes.find(([from]) => from === '@hdr')[1], texture = GPUDevice.prototype.createTexture
    GPUDevice.prototype.createTexture = function (d) { return texture.call(this, ['hdr', 'scene samples'].includes(d.label) ? { ...d, format: to } : d) }
    for (const name of ['createRenderPipeline', 'createRenderPipelineAsync']) {
      const old = GPUDevice.prototype[name]
      GPUDevice.prototype[name] = function (d) {
        if (d.multisample?.count === 4 && d.fragment) d = { ...d, fragment: { ...d.fragment, targets: d.fragment.targets.map((t) => ({ ...t, format: to })) } }
        return old.call(this, d)
      }
    }
  } }`

/** Runs in the page. */
async function sample({ events, from, ms, BATCH, pace }) {
  let tick = 0, index = 0
  const step = () => {
    const input = []
    while (events[index]?.[0] <= tick) input.push(events[index++].slice(1))
    nullblood.step(1, input)
    tick++
  }
  while (tick < from) step()
  if (pace) { // Late frames give the smallest size, then frames in time make it larger in steps.
    for (let i = 0; i < 600 && nullblood.pace(40) > 0.67; i++);
    for (let i = 0; i < 2e4 && nullblood.pace(16) < pace - 0.001; i++);
  }
  const passes = {}
  let previous = nullblood.perf().gpuMs
  let end = Infinity
  for (let i = 0; performance.now() < end; i++) {
    if (i === 10) end = performance.now() + ms // The first frames warm the clock and the pipelines.
    const start = performance.now()
    for (let k = 0; k < BATCH; k++) { step(); nullblood.draw() }
    await nullblood.idle()
    if (i >= 10) (passes.busy ??= []).push((performance.now() - start) / BATCH)
    const { gpuMs } = nullblood.perf()
    if (gpuMs === previous || i < 10) continue
    previous = gpuMs
    for (const [label, ms] of Object.entries(gpuMs)) (passes[label] ??= []).push(ms)
  }
  return passes
}

const all = {}
const at = (list, p) => list.toSorted((a, b) => a - b)[Math.floor(list.length * p)].toFixed(2)
function show(name, { total, busy, ...rest }) {
  console.log(name.padEnd(46), `n ${busy.length}`.padEnd(6), `busy ${at(busy, 0.5)}  `, `p50 ${at(total, 0.5)}  p99 ${at(total, 0.99)}  `, Object.entries(rest).filter(([, l]) => at(l, 0.5) >= 0.03).map(([k, l]) => `${k} ${at(l, 0.5)}`).join('  '))
}
const rounds = Number(o.rounds)
for (let round = 0; round < rounds; round++) {
  for (const game of games) {
    const copies = readdirSync(join(root, 'dist')).filter((d) => d === game || d.startsWith(game + '-')).filter((d) => o.only ? o.only.split(',').some((x) => d === (x === '.' ? game : `${game}-${x}`)) : true)
    const cases = copies.flatMap((d) => [[d, d, []], ...o.paces.split(',').filter(Boolean).map((p) => [`${d} at ${p}`, d, [], Number(p)]), ...Object.entries(patches[game] ?? {}).map(([k, v]) => [`${d}+${k}`, d, v])])
    if (round % 2) cases.reverse()
    for (const device of o.devices.split(',')) for (const [play, from] of MOMENTS[game].slice(0, Number(o.moments))) for (const [label, dist, changes, pace] of cases) {
      const name = [game, device, play + '@' + from, label].join(' ')
      try {
        const { events } = script(join(root, 'games', game, 'plays', `${play}.play`), device, game)
        const { page, browser, errors } = await openGame(dist, { device, query: `paused&pace=1&quality=1&scale=2&readback=1&${o.query}`, init: patched(changes), flags: UNLIMITED })
        try {
          const passes = await page.evaluate(sample, { events, from, ms: Number(o.ms), BATCH: Number(o.batch), pace })
          if (errors.length) throw Error(errors[0])
          for (const [pass, list] of Object.entries(passes)) ((all[name] ??= {})[pass] ??= []).push(...list)
          if (rounds === 1) show(name, all[name])
        } finally { await browser.close() }
      } catch (e) {
        console.log(name, 'FAILED', e.message.slice(0, 300))
        if (e.late) process.exit(1) // The next page is probably dead too, and all others wait for the GPU.
      }
    }
  }
}
if (rounds > 1) for (const [name, passes] of Object.entries(all)) show(name, passes)
