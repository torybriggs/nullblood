// Blood, the fastest JavaScript that we found, JavaScript with the same digest, and C with WebAssembly SIMD.
// The worst moment: the full herd is one dense crowd that runs. Blood and JavaScript take turns in blocks of
// ticks, so a busy machine slows both. The digests must be equal.
import { readFileSync } from 'node:fs'
import { deepStrictEqual } from 'node:assert'
import { compile } from '../scenes/clang.mjs'
import { CHROME } from '../../tools/lib/os.mjs'

compile('bench/herd/herd.c', '.build/herd/c.wasm')

const input = {
  wasm: readFileSync('.build/herd/herd.wasm').toString('base64'), rival: readFileSync('bench/scenes/s8.js').toString('base64'),
  fast: readFileSync('bench/scenes/s8_fast.js').toString('base64'), c: readFileSync('.build/herd/c.wasm').toString('base64'),
  sizes: process.argv.includes('--small') ? [5000] : [5000, 20000, 100000],
}

async function measure({ wasm, rival, fast, c, sizes }) {
  const { instance: { exports: e } } = await WebAssembly.instantiate(Uint8Array.from(atob(wasm), c => c.charCodeAt(0)))
  e.__wasm_call_ctors?.()
  const js = await import('data:text/javascript;base64,' + rival)
  const quick = await import('data:text/javascript;base64,' + fast)
  const { instance: { exports: simd } } = await WebAssembly.instantiate(Uint8Array.from(atob(c), c => c.charCodeAt(0)))
  const rows = []
  // The native test in `games/aurochs/herd_tests.blood` has the same number.
  const NATIVE = 1868645686
  {
    const h = e.herd_open(1, 5000)
    js.open(1, 5000, Array.from({ length: 32 }, (_, i) => e.herd_wave(h, i)))
    for (let i = 0; i < 200; i++) { e.herd_step(h); js.step() }
    if ((e.herd_digest(h) >>> 0) !== NATIVE || js.hash() !== NATIVE) throw Error(`native ${NATIVE}, wasm ${e.herd_digest(h) >>> 0}, JavaScript ${js.hash()}`)
  }
  for (const n of sizes) {
    const h = e.herd_open(1, n)
    const waves = Array.from({ length: 32 }, (_, i) => e.herd_wave(h, i))
    js.open(1, n, waves)
    quick.open(1, n, waves)
    js.openC(simd)
    const times = { blood: [], js: [], fast: [], c: [] }
    const run = (name, step, ticks, keep) => {
      for (let i = 0; i < ticks; i++) {
        const t = performance.now()
        step()
        if (keep) times[name].push(performance.now() - t)
      }
    }
    for (let block = 0; block < 9; block++) {
      run('blood', () => e.herd_step(h), 40, block > 0)
      run('js', js.step, 40, block > 0)
      run('fast', quick.step, 40, block > 0)
      run('c', simd.step, 40, block > 0)
    }
    const at = (name, q) => times[name].sort((a, b) => a - b)[Math.floor(times[name].length * q)]
    rows.push({
      n, blood_p50: at('blood', 0.5), blood_p99: at('blood', 0.99), js_p50: at('js', 0.5), js_p99: at('js', 0.99),
      fast_p50: at('fast', 0.5), fast_p99: at('fast', 0.99),
      c_p50: at('c', 0.5), c_p99: at('c', 0.99),
      digest: e.herd_digest(h) >>> 0, same: (e.herd_digest(h) >>> 0) === js.hash() && js.hash() === simd.hash() >>> 0,
    })
  }
  return rows
}

function report(where, rows) {
  for (const r of rows) {
    console.log(`${where} ${r.n}: Blood ${r.blood_p50.toFixed(2)} ms (p99 ${r.blood_p99.toFixed(2)}), fastest JavaScript ${r.fast_p50.toFixed(2)} ms (p99 ${r.fast_p99.toFixed(2)}), ${(r.fast_p50 / r.blood_p50).toFixed(2)} times, C ${r.c_p50.toFixed(2)} ms (p99 ${r.c_p99.toFixed(2)}), JavaScript with the same digest ${r.js_p50.toFixed(2)} ms, digest ${r.digest} ${r.same ? 'equal' : 'DIFFERENT'}`)
  }
  return rows.map(r => [r.n, r.digest, r.same])
}
const node = report('Node', await measure(input))
if (process.argv.includes('--chrome')) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ ...CHROME })
  try { deepStrictEqual(report('Chrome', await (await browser.newPage()).evaluate(measure, input)), node) }
  finally { await browser.close() }
}
if (node.some(r => !r[2])) process.exit(1)
