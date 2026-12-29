#!/usr/bin/env node
// Compares Afterglow on Nullblood with the original (three.js, WebGL 2): node bench/afterglow/compare.mjs [options]
//   --final                        the short set for a report, about 7 minutes: a new result file, and then the results page
//   --browser chrome|safari|slow|software   only one of them. `slow` is Chrome with a main thread 4 times as slow, `software` is
//                                  Chrome that draws with the processor. They stand for a weak laptop, and they are not one.
//   --size 2560x1440               only one size of the canvas in pixels
//   --quality high                 only one step of quality
//   --engine original|port         only one of them; the last numbers of the other one stay
//   --built                        use the port that is in dist/
//   --start                        only the time to the first picture and the download
// It prints tables and writes bench/afterglow/result.json. README.md explains each number. A run with a filter keeps all other numbers.
// The picture of each place goes to .build/afterglow-bench/. Look at them: a fast empty picture is not a win.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { loadavg } from 'node:os'
import { brotliCompressSync, constants } from 'node:zlib'
import { chromium } from 'playwright-core'
import { args } from '../../tools/lib/args.mjs'
import { stillSign, UNLIMITED } from '../../tools/lib/browser.mjs'
import { root, TYPES } from '../../tools/lib/files.mjs'
import { FRAMES, withSafari } from '../../tools/lib/safari.mjs'
import { commit } from './original.mjs'
import { makePage } from './page.mjs'
import { printTables } from './tables.mjs'
import { CHROME, GPU_FLAGS, gpuLock } from '../../tools/lib/os.mjs'

const here = join(root, 'bench/afterglow'), dist = join(root, 'dist'), result = join(here, 'result.json'), pictures = join(root, '.build/afterglow-bench')
const FOLDERS = { original: 'afterglow-original', port: 'afterglow' }
/** Each one is a hold of the card of about 40 s. */
const CASES = [
  ...['chrome', 'safari'].flatMap((browser) => ['ultra', 'high', 'medium', 'low'].map((quality) => ({ browser, size: [2560, 1440], quality }))),
  { browser: 'chrome', size: [1920, 1080], quality: 'high' },
  ...['slow', 'software'].map((browser) => ({ browser, size: [1366, 768], quality: 'low' })),
]
/** The browsers of players at the usual steps, and the weak laptop. */
const FINAL = ['chrome 2560x1440 high', 'safari 2560x1440 high', 'safari 2560x1440 medium', 'slow 1366x768 low', 'software 1366x768 low']
const nameOf = (c) => `${c.browser} ${c.size.join('x')} ${c.quality}`
const SOFTWARE = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader']

const { values: o } = args(import.meta.url, { options: {
  browser: { type: 'string' }, size: { type: 'string' }, quality: { type: 'string' }, engine: { type: 'string' },
  built: { type: 'boolean', default: false }, start: { type: 'boolean', default: false }, final: { type: 'boolean', default: false }, job: { type: 'string' },
} })

const TEXT = ['.html', '.js', '.css', '.wasm', '.json', '.svg'], packed = new Map()
/** Brotli 11, as a good host sends text and wasm. Done before the clock starts, because it takes about one second. */
function pack(folder) {
  for (const name of readdirSync(folder, { recursive: true })) {
    const file = join(folder, name)
    if (!TEXT.includes(extname(file)) || packed.has(file)) continue
    const raw = readFileSync(file)
    packed.set(file, brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }))
  }
}

/** A server for dist/. It keeps the size of each file that it sends. `/blank` is an empty page. `cache`: a browser can keep the files. */
async function serve(cache = 'no-store') {
  const sent = new Map()
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).replace(/\/$/, '/index.html'), file = join(dist, path)
    // The cross-origin headers give the page a clock step of 5 us in place of 100 us.
    const headers = { 'cache-control': cache, 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' }
    if (path === '/blank') { response.writeHead(200, { ...headers, 'content-type': TYPES['.html'] }).end('<!doctype html><title>Measure</title><body>'); return }
    if (!existsSync(file)) { response.writeHead(404).end(); return }
    const small = packed.get(file), body = small ?? readFileSync(file)
    sent.set(path, body.length)
    response.writeHead(200, { ...headers, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': body.length, ...(small && { 'content-encoding': 'br' }) })
    response.end(body)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://localhost:${server.address().port}`, sent, close: () => { server.closeAllConnections(); server.close() } }
}

/** A new Chrome with an empty profile. */
const chrome = (software) => chromium.launch({ ...CHROME, headless: true, args: [
  ...(software ? SOFTWARE : GPU_FLAGS), '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--disable-audio-output', '--disable-updater-scheduler', ...UNLIMITED,
] })

/** Navigation to the end of the first picture on the graphics card. `cold` is the first visit with an empty profile, `warm` the second visit. */
async function start(engine, size) {
  const server = await serve('max-age=3600'), browser = await chrome()
  try {
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 })
    await stillSign(page)
    // The original draws its first picture before its script ends. Then `DOMContentLoaded` comes: a script of type `module` holds it.
    if (engine === 'original') await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
      const gl = window.__game.parts().renderer.gl.getContext()
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      window.firstPicture = performance.now()
      window.firstLook = window.__game.parts().renderer.quality
    }))
    const visit = async () => {
      await page.goto(`${server.url}/${FOLDERS[engine]}/`)
      // The port notes the time when the card has done the first picture of its live loop.
      const ms = await page.waitForFunction(() => window.firstPicture ?? window.nullblood?.perf().loadMs.frame)
      // All that the page loads by itself, sound too: the original has its sound in the same file as its picture.
      await page.waitForLoadState('networkidle')
      return { ms: Math.round(await ms.jsonValue()), look: await page.evaluate(() => window.firstLook ?? { quality: window.nullblood.env.quality }) }
    }
    const cold = await visit(), files = Object.fromEntries(server.sent)
    await page.waitForTimeout(1500) // The browser stores its compiled code, and Auto of the original stores its answer.
    await page.goto('about:blank')
    return { cold, warm: await visit(), files }
  } finally { await browser.close(); server.close() }
}

const MEASURE = (job) => `const { compare } = await import('/bench/measure.js'); return compare(${JSON.stringify(job)})`

async function inChrome(job, url, kind) {
  const browser = await chrome(kind === 'software')
  try {
    const page = await browser.newPage({ viewport: { width: job.size[0], height: job.size[1] }, deviceScaleFactor: 1 })
    await stillSign(page)
    // Seconds of processor time of all processes of this Chrome, from its start.
    const all = await browser.newBrowserCDPSession()
    await page.exposeFunction('processorTime', async () => (await all.send('SystemInfo.getProcessInfo')).processInfo.reduce((a, p) => a + p.cpuTime, 0))
    await page.goto(`${url}/blank`)
    // Only the main thread gets slow: not the card, and not the other threads and processes of Chrome.
    if (kind === 'slow') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
    return await page.evaluate(`(async () => { ${MEASURE(job)} })()`)
  } finally { await browser.close() }
}
const inSafari = (job, url) => withSafari(async ({ open, run }) => { await open(`${url}/blank`); return run(FRAMES + '\n' + MEASURE(job)) }, 110)

/** One hold of the card, below one minute. */
async function job({ browser, size, quality, engines, startOnly }) {
  const from = performance.now(), load = loadavg()[0]
  let out = {}
  if (startOnly) {
    for (const engine of engines) {
      pack(join(dist, FOLDERS[engine]))
      const starts = []
      for (let i = 0; i < 5; i++) starts.push(await start(engine, size))
      const middle = (visit) => starts.map((s) => s[visit].ms).sort((a, b) => a - b)[2]
      out[engine] = { firstPictureMs: middle('cold'), firstLook: starts[0].cold.look, warmPictureMs: middle('warm'), warmLook: starts[0].warm.look, files: starts[0].files }
    }
  } else {
    const server = await serve()
    try { out = await (browser === 'safari' ? inSafari : inChrome)({ size, quality, engines, few: browser === 'software', image: browser !== 'safari' || quality === 'high' }, server.url, browser) } finally { server.close() }
    for (const engine of engines) {
      for (const [place, image] of Object.entries(out[engine].images)) {
        writeFileSync(join(pictures, `${place}-${size.join('x')}-${browser}-${quality}-${engine}.jpg`), Buffer.from(image.split(',')[1], 'base64'))
      }
      delete out[engine].images
    }
  }
  return { ...out, seconds: Math.round((performance.now() - from) / 1000), load }
}

const git = () => execFileSync('git', ['-C', root, 'log', '-1', '--format=%h'], { encoding: 'utf8' }).trim()

if (o.job) {
  if (existsSync(gpuLock() + '/share')) throw Error('this measurement needs the card alone')
  mkdirSync(pictures, { recursive: true })
  process.stdout.write(JSON.stringify(await job(JSON.parse(o.job))))
} else {
  const engines = o.engine ? [o.engine] : ['original', 'port']
  const cases = o.start ? [] : CASES.filter((c) => (!o.final || FINAL.includes(nameOf(c))) && (o.browser ?? c.browser) === c.browser && (o.size ?? c.size.join('x')) === c.size.join('x') && (o.quality ?? c.quality) === c.quality)
  if (engines.some((e) => !FOLDERS[e]) || (!cases.length && !o.start)) { console.error('no such case: see the start of this file'); process.exit(2) }
  makePage(o)
  copyFileSync(join(here, 'measure.js'), join(dist, 'bench/measure.js'))
  /** Read again for each write, because another run of this file can wait for the card at the same time. */
  const read = () => existsSync(result) ? JSON.parse(readFileSync(result, 'utf8')) : { cases: {} }
  /** Runs one job with the card alone, and writes its result at once, so that a stop loses nothing. The software case holds the card too: it uses all cores, and that spoils each other time. */
  function hold(name, asked) {
    const run = spawnSync(join(root, 'tools/gpu'), [...(asked.browser === 'software' ? [join(root, 'tools/cpu')] : []), process.execPath, import.meta.filename, '--job', JSON.stringify({ ...asked, engines })], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 << 20 })
    if (run.status) { console.error(`${name}: no result`); process.exitCode = 1; return }
    const { seconds, load, agent, ...rows } = JSON.parse(run.stdout)
    console.error(`${name}: ${seconds} s, load ${load.toFixed(1)}`)
    const data = read(), kept = name === 'start' ? data.start ??= {} : data.cases[name] ??= {}
    for (const e of engines) kept[e] = { commit: e === 'port' ? git() : commit(), time: new Date().toISOString(), load, agent, ...rows[e] }
    writeFileSync(result, JSON.stringify(data, null, 1) + '\n')
  }
  // No number of an older build stays in a report.
  if (o.final) writeFileSync(result, JSON.stringify({ cases: {} }) + '\n')
  for (const c of cases) hold(nameOf(c), c)
  if (o.start || (!o.browser && !o.size && !o.quality)) hold('start', { size: [2560, 1440], startOnly: true })
  printTables(read())
  if (o.final) execFileSync(process.execPath, [join(here, 'report.mjs')], { stdio: 'inherit' })
}
