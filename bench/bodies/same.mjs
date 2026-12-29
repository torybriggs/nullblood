// Does the same start give the same bytes in Node, Chrome and Safari?  node bench/bodies/same.mjs [ticks]
// Node makes the scene, so only the physics can make a difference. It exits with 1 if two states differ.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { withSafari } from '../../tools/lib/safari.mjs'
import { SCENES } from './scenes.js'
import { nullblood } from './engines.js'
import { CHROME } from '../../tools/lib/os.mjs'
const ticks = Number(process.argv[2] ?? 300), here = new URL('.',import.meta.url)
const wasm = readFileSync(new URL('out/rigid.wasm',here))
const scenes = Object.fromEntries(Object.keys(SCENES).map(name => [name,SCENES[name](1000)]))
/// FNV-1a over the bytes of all places and turns.
function play(engine,scenes,ticks) {
  return Object.entries(scenes).map(([name,scene]) => {
    const w = engine.open(scene,{ sleep: true, steps: 4 })
    for (let t = 0; t < ticks; t++) w.step()
    let h = 0x811c9dc5
    for (const b of new Uint8Array(w.poses().buffer)) h = Math.imul(h^b,0x01000193)>>>0
    return `${name} ${h.toString(16).padStart(8,'0')}`
  }).join(', ')
}
const server = createServer((q,s) => {
  const [type,body] = q.url === '/' ? ['text/html','<!doctype html>'] : q.url === '/rigid.wasm' ? ['application/wasm',wasm]
    : q.url === '/engines.js' ? ['text/javascript',readFileSync(new URL('engines.js',here))] : ['application/json',JSON.stringify(scenes)]
  s.setHeader('content-type',type); s.end(body)
}).listen(0,'127.0.0.1')
await new Promise(r => server.on('listening',r))
const home = `http://127.0.0.1:${server.address().port}/`
const script = `const { nullblood } = await import('/engines.js');
  return (${play})(nullblood(await (await fetch('/rigid.wasm')).arrayBuffer(),'rigid_'),await (await fetch('/scenes.json')).json(),${ticks})`
const chrome = async () => {
  const { chromium } = await import('playwright-core')
  const b = await chromium.launch({ ...CHROME, headless: true, args: ['--disable-gpu'] })
  try { const p = await b.newPage(); await p.goto(home); return await p.evaluate(`(async () => { ${script} })()`) } finally { await b.close() }
}
const safari = () => withSafari(async s => { await s.open(home); return s.run(script) })
const found = { Node: play(nullblood(wasm,'rigid_'),scenes,ticks) }
for (const [name,ask] of Object.entries({ Chrome: chrome, Safari: safari })) found[name] = await ask().catch(e => 'no answer: '+e.message)
server.close()
for (const [name,h] of Object.entries(found)) console.log(name.padEnd(7),h)
process.exit(new Set(Object.values(found)).size === 1 ? 0 : 1)
