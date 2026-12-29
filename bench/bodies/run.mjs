// Times, alone in one process:    node bench/bodies/run.mjs [--chrome] [--only 'pile 4000 false'] [--rounds 3]
// Quality, no times:              node bench/bodies/run.mjs --check
// Both take --steps 2,3,4 (solver steps), --awake (only with sleep off), --engines now,before,rapier,jolt and --json <file>. `--join a.json,b.json` prints one table of files.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHROME } from '../../tools/lib/os.mjs'
const here = dirname(fileURLToPath(import.meta.url)), rivals = join(homedir(),'.cache/ichor/rivals/physics/node_modules')
const arg = name => { const i = process.argv.indexOf('--'+name); return i < 0 ? undefined : process.argv[i+1] }
const files = {
  '/rapier.js': join(rivals,'@dimforge/rapier3d-simd-compat/dist/rapier.mjs'),
  '/jolt.js': join(rivals,'jolt-physics/dist/jolt-physics.wasm-compat.js'),
  '/now.wasm': join(here,'out/rigid.wasm'), '/before.wasm': join(here,'out/before.wasm'),
  ...Object.fromEntries(['suite.js','scenes.js','engines.js'].map(f => ['/'+f,join(here,f)]))
}
const options = { check: process.argv.includes('--check'), rounds: Number(arg('rounds') ?? 3), only: arg('only'), ...(arg('steps') && { steps: arg('steps').split(',').map(Number) }), ...(process.argv.includes('--awake') && { sleeps: [false] }), ...(arg('counts') && { counts: arg('counts').split(',').map(Number) }) }
const use = (arg('engines') ?? 'now,rapier').split(',')
let rows
if (arg('join')) {
  const all = arg('join').split(',').flatMap(f => JSON.parse(readFileSync(f,'utf8')))
  const suite = await import('./suite.js')
  rows = suite.join(all.filter(r => r.move !== undefined && r.move !== null || r.fault),all.filter(r => r.deep !== undefined))
} else if (process.argv.includes('--chrome')) {
  const { chromium } = await import('playwright-core')
  const server = createServer((q,s) => {
    const file = files[q.url]
    s.setHeader('content-type',q.url.endsWith('.wasm') ? 'application/wasm' : q.url === '/' ? 'text/html' : 'text/javascript')
    if (q.url === '/') s.end('<!doctype html>')
    else if (file && existsSync(file)) s.end(readFileSync(file)); else s.writeHead(404).end()
  }).listen(0,'127.0.0.1')
  await new Promise(r => server.on('listening',r))
  const browser = await chromium.launch({ ...CHROME, headless:true, args:['--disable-gpu'] })
  try {
    console.log('Chrome',browser.version())
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${server.address().port}/`)
    rows = await page.evaluate(async ({options,use}) => {
      const get = async u => { const r = await fetch(u); return r.ok ? await r.arrayBuffer() : undefined }
      const { suite } = await import('/suite.js')
      return await suite({ ...options, now: !use.includes('now') ? undefined : await get('/now.wasm'), before: !use.includes('before') ? undefined : await get('/before.wasm'),
        R: !use.includes('rapier') ? undefined : (await import('/rapier.js')).default, J: !use.includes('jolt') ? undefined : (await import('/jolt.js')).default })
    },{options,use})
  } finally { await browser.close(); server.close() }
} else {
  const { suite } = await import('./suite.js')
  const read = f => existsSync(files[f]) ? readFileSync(files[f]) : undefined
  console.log('Node',process.version)
  rows = await suite({ ...options, now: !use.includes('now') ? undefined : read('/now.wasm'), before: !use.includes('before') ? undefined : read('/before.wasm'),
    R: !use.includes('rapier') ? undefined : (await import(files['/rapier.js'])).default, J: !use.includes('jolt') ? undefined : (await import(files['/jolt.js'])).default })
}
const { table } = await import('./suite.js')
console.log(table(rows))
if (arg('json')) writeFileSync(arg('json'),JSON.stringify(rows,null,1))
