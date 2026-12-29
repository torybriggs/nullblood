// The cost of the walker, its camera, rays and overlaps in a large level: node bench/walk/run.mjs [--quick]
// The same WebAssembly build as a game, in Node (V8). The answer of each part is also a check: equal sums before and after a change.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { root } from '../../tools/lib/files.mjs'
import { bloodEnv } from '../../tools/lib/os.mjs'
const out = root + '.build/walk/bench.wasm'
mkdirSync(root + '.build/walk', { recursive: true })
execFileSync('blood', ['build', 'bench/walk', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--opt', '3', '-o', out], {
  cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: bloodEnv(),
})
const module = new WebAssembly.Module(readFileSync(out))
const env = new Proxy({}, { get: (_, name) => (...a) => { throw Error('import ' + String(name)) } })
const imports = Object.fromEntries(WebAssembly.Module.imports(module).map((i) => [i.module, env]))
const PARTS = [['walker', 1], ['solver', 1], ['camera', 1], ['ray', 100], ['overlap', 100]]
const rows = []
for (const [kind, count] of [[1, 100], [1, 300], [1, 1000], [0, 1000], [0, 10000]]) {
  const x = new WebAssembly.Instance(module, imports).exports
  const row = { level: `${count} ${kind ? 'boxes' : 'triangles'}` }
  const level = x.walk_open(kind, count)
  for (const [i, [name, each]] of PARTS.entries()) {
    let best = Infinity, sum = 0
    x.walk_run(level, i, 3)
    for (let k = 0; k < 5; k++) {
      const n = count > 2000 ? 6 : 40, t = performance.now()
      sum += x.walk_run(level, i, n)
      best = Math.min(best, (performance.now() - t) * 1000 / n / each)
    }
    row[name + ' µs'] = +best.toFixed(best < 10 ? 2 : 0)
    row[name + ' sum'] = +sum.toFixed(3)
  }
  rows.push(row)
}
console.table(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.endsWith('sum')))))
console.log('sums', rows.map((r) => PARTS.map(([n]) => r[n + ' sum']).join(' ')).join(' | '))
