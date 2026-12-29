// The sound files of a game on a slow network, in headless Chrome: when each file is here, and the longest picture while they come and while they are decoded.
// tools/gpu node bench/audio/slow.mjs <game> [Mbit/s, 1.5] [query]   (build the game first)
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { openGame } from '../../tools/lib/browser.mjs'
import { root, TYPES } from '../../tools/lib/files.mjs'

const [game, speed = '1.5', query = 'seed=1&telemetry=0'] = process.argv.slice(2), step = 20
const queue = [] // All answers share one line, as on a phone.
const line = setInterval(() => {
  let room = Number(speed) * 1e6 / 8 * step / 1000
  while (room > 0 && queue.length) {
    const job = queue[0], part = job.body.subarray(job.at, job.at + room)
    job.answer.write(part); job.at += part.length; room -= part.length
    if (job.at >= job.body.length) { job.answer.end(); queue.shift() }
  }
}, step)
const server = createServer(async (ask, answer) => {
  const path = new URL(ask.url, 'http://x').pathname, type = TYPES[extname(path)] ?? 'application/octet-stream'
  try {
    let body = await readFile(join(root, 'dist', path))
    const pack = /\.(js|wasm|html)$/.test(path)
    if (pack) body = gzipSync(body)
    answer.writeHead(200, { 'content-type': type, 'content-length': body.length, ...(pack ? { 'content-encoding': 'gzip' } : {}), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' })
    queue.push({ answer, body, at: 0 })
  } catch { answer.writeHead(404).end() }
}).listen(0)
await new Promise((r) => server.once('listening', r))
const from = Date.now()
const { browser, page, errors } = await openGame(game, { query, size: [960, 540], origin: `http://localhost:${server.address().port}`, init: `
  window.log = { frames: [], files: [] }
  let last = 0
  const tick = (t) => { if (last) log.frames.push([t, t - last]); last = t; requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  const decode = BaseAudioContext.prototype.decodeAudioData
  BaseAudioContext.prototype.decodeAudioData = async function (bytes) {
    const it = { kB: Math.round(bytes.byteLength / 1000), here: performance.now() }
    log.files.push(it)
    const sound = await decode.call(this, bytes)
    it.decoded = performance.now(); it.seconds = sound.duration
    return sound
  }` })
try {
  console.log(`${game} at ${speed} Mbit/s: the page runs after ${((Date.now() - from) / 1000).toFixed(1)} s`)
  await page.waitForTimeout(1500)
  await page.evaluate(() => { log.tap = performance.now() })
  await page.keyboard.press('Space')
  let idle = 0
  while (idle < 4 && Date.now() - from < 55000) { await page.waitForTimeout(1000); idle = queue.length ? 0 : idle + 1 }
  await page.waitForTimeout(3000)
  const { frames, files, tap } = await page.evaluate(() => log), sound = await page.evaluate(() => nullblood.audio.measure())
  const longest = (a, b) => { const all = frames.filter(([t]) => t > a && t <= b).map(([, d]) => d).sort((x, y) => x - y); return `${all.at(-1)?.toFixed(1)} ms, median ${all[all.length >> 1]?.toFixed(1)}` }
  for (const f of files) console.log(`${f.kB} kB (${f.seconds.toFixed(0)} s of sound): here ${((f.here - tap) / 1000).toFixed(1)} s after the tap, decoded in ${(f.decoded - f.here).toFixed(0)} ms. Longest picture from its arrival to 1 s after its decode: ${longest(f.here - 20, f.decoded + 1000)}`)
  const end = files.at(-1).decoded + 1000
  console.log(`from the tap to the last file: longest ${longest(tap, end)}. After it: ${longest(end, 1e9)}`)
  console.log(`audio thread: ${sound.blocks} blocks, ${sound.gaps} gaps, load ${sound.load.toFixed(1)} %, errors ${errors.length}`)
} finally { await browser.close(); clearInterval(line); server.close(); server.closeAllConnections() }
