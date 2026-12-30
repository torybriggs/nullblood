// Are the GPU commands of two builds the same? node tools/harness/commands.mjs <game> <old.wasm> [new.wasm]
// It runs both with no browser and no GPU: each quality, a phone, a desktop with 3840 x 2160 pixels (more than each limit of the 3D picture),
// and three hosts: Chrome, WebKit (`sample_shading`) and the Linux app on NVIDIA (`direct_draws`).
// The first picture, 240 ticks with keys, a picture each 8 ticks, then a new size. It compares each word and each float that goes to the GPU: objects, shaders, draws and
// uploads. The same commands with the same files give the same picture for the same cost, and no capture shows that so exactly.
// It loads no files. Compare the files of the two builds too, and take a capture of a game that draws a model from a file.
// Use it for a change that must not change the picture. The exit code is 1 at the first difference, and the text says where it is.
// Each quality has its own thread. Put tools/cpu before it. Slumberfell needs about 40 s.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { loadGame } from '../../host/wasm.js'
import { noGpu } from '../lib/nogpu.mjs'
import { DEVICES, root } from '../lib/files.mjs'

const [game, old, now = join(root, 'dist', game ?? '', 'game.wasm')] = process.argv.slice(2)
if (!old) { console.error('Usage: node tools/harness/commands.mjs <game> <old.wasm> [new.wasm]'); process.exit(2) }

/** The smallest limits of WebGPU, and the bits of a host (`Caps.from_words`). */
const HOSTS = { Chrome: 31, WebKit: 31 | 32, NVIDIA: 31 | 128 }
const caps = (bits) => [bits, 256, 16384, 8, 134217728, 8192, 32, 16]

/** All commands of one run as [moment, words, floats]. */
async function record(file, quality, [width, height], scale, bits) {
  const list = []
  let moment = 'open'
  const g = await loadGame(readFileSync(file), (memory, at, count, staging, floats) => {
    noGpu(memory, at, count)
    list.push([moment, new Uint32Array(memory, at, count).slice(), new Uint32Array(memory, staging, floats).slice()])
  })
  const screen = (w, h) => [Math.round(w * scale), Math.round(h * scale), scale, 0, 0, 0, 0]
  g.open(1, quality, screen(width, height), caps(bits))
  moment = 'first picture'
  g.draw(0)
  for (let tick = 1; tick <= 240; tick++) {
    if (tick === 20) g.key('Enter', true)
    if (tick === 24) g.key('Enter', false)
    if (tick === 60) { g.key('KeyW', true); g.key('ArrowRight', true) }
    if (tick === 150) g.key('Space', true)
    g.step(1)
    moment = `tick ${tick}`
    if (tick % 8 === 0) g.draw(0.5)
  }
  moment = 'new size'
  g.resize(screen(height, width))
  g.draw(0)
  return list
}

const at = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i; return -1 }

/** The words that are the same in all runs of a quality, or a text with the first difference. */
async function compare(quality) {
  let words = 0
  for (const [device, scale] of [['phone', 2], ['desktop', 2]]) for (const [host, bits] of Object.entries(HOSTS)) {
    const [a, b] = [await record(old, quality, DEVICES[device], scale, bits), await record(now, quality, DEVICES[device], scale, bits)]
    const where = `${game}: quality ${quality}, ${device}, ${host}`
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (!a[i] || !b[i]) return `${where}: ${a.length} and ${b.length} command buffers, the first extra one at ${(a[i] ?? b[i])[0]}`
      if (a[i][0] !== b[i][0]) return `${where}: command buffer ${i} is at ${a[i][0]} and ${b[i][0]}`
      for (const [k, kind] of [[1, 'command word'], [2, 'uploaded lane']]) {
        const n = at(a[i][k], b[i][k])
        if (n < 0) continue
        const from = Math.max(n - 30, 0)
        const text = (list) => new TextDecoder().decode(new Uint8Array(list.slice(from, from + 60).buffer)).replace(/[^\x20-\x7e]+/g, ' ')
        return `${where}: ${kind} ${n} differs at ${a[i][0]}: ${a[i][k][n]} and ${b[i][k][n]}\n  old: ${text(a[i][k])}\n  new: ${text(b[i][k])}`
      }
      words += a[i][1].length + a[i][2].length
    }
  }
  return words
}

if (isMainThread) {
  const parts = await Promise.all([0, 1, 2, 3].map((quality) => new Promise((done, failed) => {
    new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: quality }).once('message', done).once('error', failed)
  })))
  const faults = parts.filter((p) => typeof p === 'string')
  for (const f of faults) console.error(f)
  if (faults.length) process.exit(1)
  console.log(`${game}: the same ${(parts.reduce((a, b) => a + b) / 1e6).toFixed(1)} million words in 24 runs`)
} else parentPort.postMessage(await compare(workerData))
