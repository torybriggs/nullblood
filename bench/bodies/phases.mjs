// Where the time of a step goes: SYMBOLS=1 bench/bodies/build rigid && node --cpu-prof ... is not exact for inlined code,
// so this script reads a CPU profile by function name. node bench/bodies/phases.mjs [stacks|pile] [n]
import { Session } from 'node:inspector/promises'
import { readFileSync } from 'node:fs'
import { SCENES } from './scenes.js'
import { nullblood } from './engines.js'
const [scene = 'pile', n = '4000'] = process.argv.slice(2)
const w = nullblood(readFileSync(new URL('out/rigid.wasm',import.meta.url)),'rigid_').open(SCENES[scene](Number(n)),{ sleep:false, steps:4 })
for (let t = 0; t < 60; t++) w.step()
const s = new Session; s.connect()
await s.post('Profiler.enable'); await s.post('Profiler.setSamplingInterval',{ interval:200 }); await s.post('Profiler.start')
for (let t = 0; t < 300; t++) w.step()
const { profile } = await s.post('Profiler.stop')
const own = new Map
for (const node of profile.nodes) own.set(node.callFrame.functionName,(own.get(node.callFrame.functionName) ?? 0)+node.hitCount)
const total = [...own.values()].reduce((a,b) => a+b)
for (const [name,hits] of [...own].sort((a,b) => b[1]-a[1]).slice(0,14)) console.log((100*hits/total).toFixed(1).padStart(5)+'%',name)
