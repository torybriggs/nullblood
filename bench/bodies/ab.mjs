// Compare two builds of the engine with each other: node bench/bodies/ab.mjs <old.wasm> <new.wasm> [rounds]
// Each tick takes its fastest round. The rounds alternate.
import { readFileSync } from 'node:fs'
import { SCENES } from './scenes.js'
import { nullblood } from './engines.js'
const [a,b,rounds = 5] = process.argv.slice(2), files = [a,b].map(f => nullblood(readFileSync(f),'rigid_'))
for (const [name,n] of [['stacks',4000],['pile',4000]]) {
  const best = files.map(() => [])
  for (let r = 0; r < rounds; r++) files.forEach((e,k) => {
    const w = e.open(SCENES[name](n),{ sleep:false, steps:4 })
    for (let t = 0; t < 200; t++) { const s = performance.now(); w.step(); best[k][t] = Math.min(best[k][t] ?? 1e9,performance.now()-s) }
  })
  const mean = xs => xs.slice(20).reduce((x,y) => x+y)/(xs.length-20)
  console.log(name,n,best.map(x => mean(x).toFixed(2)+' ms').join(' -> '))
}
