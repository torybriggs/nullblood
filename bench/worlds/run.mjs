#!/usr/bin/env node
// How large one world can be with all of it in memory, in WebKit (the engine of Safari) or in Chrome, with the GPU alone:
// tools/gpu node bench/worlds/run.mjs <wide|paintings|vast|vale> <size> [more sizes] [--chrome] [--seconds 6] [--out FILE]
// tools/gpu node bench/worlds/run.mjs places 30 --seconds 1.7 [--chrome] [--out FILE]   30 places come and go, and each one takes 1.7 s
// tools/gpu node bench/worlds/run.mjs squares '{"block":2,"speed":50,"seconds":30}' [more] [--chrome] [--out FILE]   ground that is made while the player walks
// Build labsquares, labwide, labvast and labplaces first. `site/bench/worlds.js` does the work, also for the page that a phone opens.
// It adds one JSON line for each size to FILE. In WebKit the line has the memory of the page process and of the GPU process too.
import { execFile } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { openChrome } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'
import { servePages } from '../../tools/lib/pages.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'

const { values: o, positionals: [kind, ...sizes] } = parseArgs({ allowPositionals: true, options: { chrome: { type: 'boolean' }, seconds: { type: 'string', default: '6' }, out: { type: 'string' } } })
const exec = promisify(execFile)

/** The processes of WebKit on this Mac: a page and a GPU process belong to this test if they were not there before it. */
async function processes() {
  const { stdout } = await exec('ps', ['-axo', 'pid=,comm='])
  return stdout.split('\n').flatMap((line) => { const m = /^\s*(\d+)\s.*WebKit\.(WebContent|GPU)$/.exec(line); return m ? [{ pid: m[1], kind: m[2] }] : [] })
}
const footprint = async (pid) => Math.round(Number(/phys_footprint: (\d+)/.exec((await exec('footprint', ['-f', 'bytes', pid]).catch(() => ({ stdout: '' }))).stdout)?.[1]) / 2 ** 20)

const before = new Set((await processes()).map((p) => p.pid))
/** MB of the largest page process and the largest GPU process of this test. */
async function footprints() {
  const ours = (await processes()).filter((p) => !before.has(p.pid))
  const all = await Promise.all(ours.map(async (p) => ({ ...p, mb: await footprint(p.pid) })))
  const most = (name) => Math.max(...all.filter((p) => p.kind === name).map((p) => p.mb))
  return { pageMb: most('WebContent'), gpuMb: most('GPU') }
}

const pages = await servePages((path) => {
  const inBuild = join(root, 'dist', path)
  return path.startsWith('/bench/') && !existsSync(inBuild) ? join(root, 'site', path) : inBuild
})
const print = (row) => {
  if (o.out) appendFileSync(o.out, `${JSON.stringify(row)}\n`)
  const { all, crossing: c } = row
  console.log(`${kind} ${row.size}: ready ${row.readyMs.toFixed(0)} ms (open ${row.openMs.toFixed(0)}), wasm ${row.wasmMb} GPU ${row.gpuMb} (peak ${row.gpuPeakMb}) MB, process ${row.process?.pageMb} + ${row.process?.gpuMb} MB`)
  console.log(`  tick ${row.tickMs} (no save ${row.tickNoSaveMs ?? '-'}) draw ${row.drawMs} ms; all: tick ${all?.tickMs ?? '-'} draw ${all?.drawMs ?? '-'} ms`)
  console.log(`  crossing: frame ${c.frameMs.p50} p99 ${c.frameMs.p99} max ${c.frameMs.max}, cpu ${c.cpuMs.p50} p99 ${c.cpuMs.p99} max ${c.cpuMs.max} ms, asked ${c.askedKb} KB, late ${c.droppedFrames} of ${c.frameMs.n}; save ${JSON.stringify(c.save)}; ${row.errors.join(' | ')}`)
}

/** The page asks for the footprint after each round, and the game goes on. */
async function walk({ open, run }) {
  await open(`${pages.base}/bench/blank.html`)
  await run(`const { places } = await import('/bench/worlds.js')
    window.asks = []
    window.result = places(${sizes[0]}, ${o.seconds}, () => new Promise((tell) => asks.push(tell)))
    window.result.catch(() => {}).then(() => { window.over = true })`)
  while (await run('while (!asks.length && !window.over) await new Promise((r) => setTimeout(r, 20)); return asks.length > 0')) {
    const process = o.chrome ? undefined : await footprints()
    await run(`asks.shift()(${JSON.stringify(process)})`)
  }
  const { data, errors } = await run('return await result')
  const row = { kind, size: Number(sizes[0]), browser: o.chrome ? 'chrome' : 'webkit', at: new Date().toISOString(), ...data, errors }
  if (o.out) appendFileSync(o.out, `${JSON.stringify(row)}\n`)
  console.log(`places ${row.size}, ${row.seconds} s each, sound ${row.sound}: ready ${row.readyMs.toFixed(0)} ms, peak ${row.gpuPeakMb} MB of GPU`)
  row.rounds.forEach((r, i) => console.log(`  round ${i + 1}: wasm ${r.wasmMb} GPU ${r.gpuMb} sound ${r.soundMb ?? '-'} MB, ${r.objects} objects, process ${r.process?.pageMb ?? '-'} + ${r.process?.gpuMb ?? '-'} MB, sound gaps ${r.gaps} jumps ${r.jumps}`))
  console.log(`  joins, longest frame ms: ${row.joins.map((j) => j.longestMs.toFixed(0)).join(' ')}\n  longest work ms: ${row.joins.map((j) => j.workMs.toFixed(1)).join(' ')}\n  ready after ms: ${row.joins.map((j) => `${j.readyMs?.toFixed(0)}${j.late ? '!' : ''}`).join(' ')}\n  sound after ms: ${row.joins.map((j) => j.soundMs?.toFixed(0) ?? '-').join(' ')}`)
  for (const l of row.long) console.log(`  long frame ${JSON.stringify(l)}`)
  const c = row.crossing
  console.log(`  frame ${c.frameMs.p50} p99 ${c.frameMs.p99} max ${c.frameMs.max}, work ${c.cpuMs.p50} p99 ${c.cpuMs.p99} max ${c.cpuMs.max} ms, late ${c.droppedFrames} of ${c.frameMs.n}; ${row.errors.join(' | ')}`)
}

async function work({ open, run, size }) {
  await size(951, 537)
  if (kind === 'places') return walk({ open, run })
  if (kind === 'squares') {
    for (const text of sizes) {
      await open(`${pages.base}/bench/blank.html`)
      const { data, errors } = await run(`const { squares } = await import('/bench/worlds.js'); return await squares(${text})`)
      const row = { kind, browser: o.chrome ? 'chrome' : 'webkit', at: new Date().toISOString(), ...data, errors }
      if (o.out) appendFileSync(o.out, `${JSON.stringify(row)}\n`)
      console.log(JSON.stringify(row))
    }
    return
  }
  for (const n of sizes) {
    // A new page for each size: wasm memory never gets smaller, and Safari keeps the old page for a time.
    await open(`${pages.base}/bench/blank.html`)
    // The page asks for the footprint while the game is open, and waits for the answer.
    await run(`window.asked = new Promise((r) => { window.ask = r }); window.told = new Promise((r) => { window.tell = r })
      const { still } = await import('/bench/worlds.js')
      window.result = still('${kind}', ${n}, () => { ask(); return told })
      window.result.catch(() => ask())`)
    await run('await asked')
    const process = o.chrome ? undefined : await footprints()
    const a = await run(`tell(${JSON.stringify(process)}); return await result`)
    await open(`${pages.base}/bench/blank.html`)
    const b = await run(`const { crossing } = await import('/bench/worlds.js'); return await crossing('${kind}', ${n}, ${o.seconds})`)
    print({ kind, size: Number(n), browser: o.chrome ? 'chrome' : 'webkit', at: new Date().toISOString(), ...a.data, crossing: b.data, errors: [...a.errors, ...b.errors] })
  }
}

try {
  if (o.chrome) {
    const browser = await openChrome()
    try {
      const page = await browser.newPage({ viewport: { width: 951, height: 537 }, deviceScaleFactor: 2 })
      await work({ open: (url) => page.goto(url), size: async () => {}, run: (script) => page.evaluate(`(async () => { ${script} })()`) })
    } finally { await browser.close() }
  } else await withSafari(work, 150, { sound: kind === 'places' })
} catch (e) { console.error(e.message); process.exitCode = 1 }
pages.close()
