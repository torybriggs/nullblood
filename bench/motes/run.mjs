// Use the same Wasm bytes and inputs in all three runtimes. No network or page is required.
import { readFileSync } from 'node:fs'
import { deepStrictEqual } from 'node:assert'
import { script } from '../../tools/harness/script.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'
import { CHROME } from '../../tools/lib/os.mjs'

const bytes = path => readFileSync(path).toString('base64')
const input = {
  host: bytes('host/wasm.js'), game: bytes('.build/motes/myriad.web.wasm'), stress: bytes('.build/motes/motes.wasm'),
  events: script('90 hold .55,.4; 120 hold .75,.6', 'desktop', 'myriad', [1280, 720]).events,
}

async function measure({ host, game, stress, events }) {
  const { loadGame } = await import('data:text/javascript;base64,' + host)
  const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
  const { instance: { exports: e } } = await WebAssembly.instantiate(decode(stress))
  e.__wasm_call_ctors?.()
  const rows = []
  function time(label, batches, ticks, step) {
    const samples = []
    for (let i = 0; i < batches; i++) {
      const start = performance.now()
      step(ticks)
      samples.push((performance.now() - start) / ticks)
    }
    const ms = samples.sort((a, b) => a - b)[batches >> 1]
    rows.push({ label, ms: ms.toFixed(3), hz: Math.round(1000 / ms) })
  }
  for (const n of [32768, 65536]) {
    const h = e.motes_open(n)
    e.motes_step(h, 120)
    time('spread ' + n, 17, 32, k => e.motes_step(h, k))
    rows.at(-1).digest = BigInt.asUintN(64, e.motes_close(h)).toString()
  }
  const g = await loadGame(decode(game), () => {})
  for (const scene of ['idle', 'two touches', 'pilot']) {
    g.open(1, 2, [1280, 720, 1, 0, 0, 0, 0])
    if (scene === 'pilot') {
      g.step(60)
      g.key(':auto', true)
      g.step(2100)
      time(scene, 15, 40, g.step)
    } else if (scene === 'idle') {
      g.step(300)
      time(scene, 13, 128, g.step)
    } else {
      let at = 0
      for (const [tick, ...pointer] of events) {
        if (tick > at) g.step(tick - at)
        g.pointer(...pointer)
        at = tick
      }
      g.step(1000 - at)
      time(scene, 15, 128, g.step)
    }
    const state = JSON.parse(g.state())
    if (scene === 'pilot' && !state.won) throw Error('The pilot did not win')
    Object.assign(rows.at(-1), { digest: state.motes, alive: state.alive })
  }
  return rows
}

const safari = () => withSafari(({ run }) => run(`return (${measure})(${JSON.stringify(input)})`), 120)

let reference
function report(runtime, rows) {
  for (const { label, ms, hz, digest, alive } of rows) {
    console.log(runtime, label, ms, 'ms/tick', hz, 'ticks/s', digest, alive ?? '')
  }
  const results = rows.map(({ label, digest, alive }) => [label, digest, alive])
  reference ??= results
  deepStrictEqual(results, reference)
}
report('Node', await measure(input))
if (process.argv.includes('--browsers')) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ ...CHROME })
  try { report('Chrome', await (await browser.newPage()).evaluate(measure, input)) }
  finally { await browser.close() }
  report('Safari', await safari())
}
