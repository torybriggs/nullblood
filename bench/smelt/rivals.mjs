// The storm of Smelt: Blood, the fastest JavaScript that we found, and C with WebAssembly SIMD. They take turns.
// node bench/smelt/rivals.mjs [1|2] [steps] [--chrome] [--why]     1 is 1024 × 1024 cells, 2 is 4096 × 1024.
// `--why` adds the simple JavaScript of `s7.js`, and the same C without SIMD: 64 cells in one integer.
// Build Smelt first: tools/build smelt. The digests must be equal at the end of each block.
import { readFileSync } from 'node:fs'
import { compile } from '../scenes/clang.mjs'
import { CHROME } from '../../tools/lib/os.mjs'

const [size, steps] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 400)]
const why = process.argv.includes('--why')
compile('bench/smelt/planes.c', '.build/planes.wasm')
if (why) compile('bench/smelt/planes.c', '.build/planes64.wasm', false)

async function compare({ host, game, js, c, plain, c64, size, steps }) {
  const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
  const load = text => import('data:text/javascript;base64,' + text)
  const [{ loadGame }, fast, { instance: { exports: simd } }] = await Promise.all([load(host), load(js), WebAssembly.instantiate(bytes(c))])
  const g = await loadGame(bytes(game), () => {})
  g.open(1, 2, [1280, 720, 1, 0, 0, 0, 0])
  g.tune('bench', size)
  fast.open(1, size)
  simd.open(1, size)
  const extra = []
  if (plain) {
    const [first, { instance: { exports: scalar } }] = await Promise.all([load(plain), WebAssembly.instantiate(bytes(c64))])
    first.open(1, size)
    scalar.open(1, size)
    extra.push(['plain', first.step], ['c64', scalar.step])
  }
  const sides = [['blood', () => g.step(1)], ['js', fast.step], ['c', simd.step], ...extra].map(([name, step]) => ({ name, step, ms: [] }))
  const BLOCK = 20, WARM = 60
  let digest
  for (let n = 0; n < WARM + steps; n += BLOCK) {
    for (const { step, ms } of sides) for (let i = 0; i < BLOCK; i++) {
      const t = performance.now()
      step()
      if (n >= WARM) ms.push(performance.now() - t)
    }
    sides.push(sides.shift())
    const all = [Number(JSON.parse(g.state()).digest), fast.hash() >>> 0, simd.hash() >>> 0]
    if (all[0] !== all[1] || all[0] !== all[2]) throw Error(`the digests differ after ${n + BLOCK} steps: ${all}`)
    digest = all[0]
  }
  const out = { cells: size === 2 ? '4096x1024' : '1024x1024', n: steps, digest }
  for (const { name, ms } of sides) {
    ms.sort((a, b) => a - b)
    out[name] = { p50: +ms[ms.length >> 1].toFixed(2), p99: +ms[Math.floor(ms.length * .99)].toFixed(2) }
  }
  out.jsToBlood = +(out.js.p50 / out.blood.p50).toFixed(2)
  out.cToBlood = +(out.c.p50 / out.blood.p50).toFixed(2)
  return out
}

const read = path => readFileSync(path).toString('base64')
const input = { host: read('host/wasm.js'), game: read('dist/smelt/game.wasm'), js: read('bench/scenes/s7_fast.js'), c: read('.build/planes.wasm'), size, steps,
  ...(why && { plain: read('bench/scenes/s7.js'), c64: read('.build/planes64.wasm') }) }
if (process.argv.includes('--chrome')) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ ...CHROME })
  try { console.log('Chrome', browser.version(), JSON.stringify(await (await browser.newPage()).evaluate(compare, input))) } finally { await browser.close() }
} else console.log('Node', process.version, JSON.stringify(await compare(input)))
