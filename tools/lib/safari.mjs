// Opens pages in WebKit, the engine of Safari, on this Mac. The program is webkit.swift: it has its own graphics process, which ends with it.
// Do not use `safaridriver`. It puts the test into the graphics process that the Safari of the user has, and the canvases and buffers of
// WebGPU stay there after the test: 66 GB after two days of tests (2026-12-28).
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as pause } from 'node:timers/promises'
import { needMac } from './os.mjs'

/**
 * Code for a page that must not wait for the screen. WebKit gives 60 frames in a second. Messages do not wait: they replace the timers
 * of the page, and the animation frames of the page and of each frame that it opens.
 */
export const FRAMES = `
  const waiting = new Map(), { port1, port2 } = new MessageChannel()
  let last = 0
  const later = (f, ms = 0) => { waiting.set(++last, [performance.now() + ms, f]); if (waiting.size === 1) port2.postMessage(0); return last }
  const frame = (f) => later(() => f(performance.now()), 16)
  port1.onmessage = () => {
    for (const { contentWindow: w } of document.querySelectorAll('iframe')) try { if (!w.fixed) { w.fixed = 1; w.requestAnimationFrame = frame } } catch {}
    const now = performance.now()
    for (const [id, [at, f]] of [...waiting]) if (at <= now && waiting.delete(id)) try { f() } catch (e) { reportError(e) }
    if (waiting.size) port2.postMessage(0)
  }
  window.setTimeout = later
  window.clearTimeout = (id) => waiting.delete(id)
  window.requestAnimationFrame = frame`

/** The program for this source. The first use builds it: 2 s. */
function program() {
  const source = join(import.meta.dirname, 'webkit.swift')
  const home = join(homedir(), '.cache/ichor/webkit'), path = join(home, createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 12))
  if (!existsSync(path)) {
    mkdirSync(home, { recursive: true })
    execFileSync('swiftc', ['-O', '-o', `${path}.${process.pid}`, source], { stdio: ['ignore', 'ignore', 'inherit'] })
    renameSync(`${path}.${process.pid}`, path)
  }
  return path
}

/**
 * Runs `use({ open, run, size, shot, mouse, pid })` with one page and closes it. `run(script)` runs an async function body in the page and gives its
 * result, as JSON has it. `size(width, height)` is the page in CSS pixels. `shot(path)` writes a PNG of the page when the page answers: a page that is busy gives it later. `pid` is the process of the program.
 * `mouse(kind, x, y, by)` is a real mouse at a CSS pixel of the page: `down`, `drag`, `up`, or `wheel` with `by` pixels. There is no touch: a Mac has none.
 * `sound: true` permits sound. Use it only to measure sound or a live game: when a page ends while its sound output is open, `coreaudiod` keeps the
 * output for many minutes, and 13 of them used three cores of this Mac (2026-12-29). So the page goes away first.
 */
export async function withSafari(use, seconds = 50, { sound = false } = {}) {
  needMac('A test in the engine of Safari')
  const child = spawn(program(), sound ? ['sound'] : [], { stdio: ['pipe', 'pipe', 'ignore'] })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  // The program also ends by itself when this process ends, because its input closes.
  const stop = () => child.kill()
  process.once('exit', stop)
  child.stdin.on('error', () => {})
  async function ask(command) {
    child.stdin.write(`${JSON.stringify(command)}\n`)
    const { value: line, done } = await lines.next()
    if (done) throw Error('WebKit ended')
    const { value, error } = JSON.parse(line)
    if (error) throw Error(error)
    return value
  }
  let timer
  const late = new Promise((_, no) => { timer = setTimeout(() => no(Error(`no answer from WebKit in ${seconds} s`)), seconds * 1000) })
  try {
    return await Promise.race([late, use({
      pid: child.pid,
      open: (url) => ask({ open: url }),
      size: (width, height) => ask({ size: [width, height] }),
      shot: (path) => ask({ shot: path }),
      mouse: (kind, x, y, by = 0) => ask({ mouse: kind, at: [x, y], by }),
      run: async (script) => JSON.parse(await ask({ run: `return JSON.stringify({ value: await (async () => { ${script}\n })() })` })).value,
    })])
  } finally {
    clearTimeout(timer)
    if (sound) await Promise.race([ask({ open: 'about:blank' }).then(() => pause(300)), pause(2000)]).catch(() => {})
    stop()
    process.off('exit', stop)
  }
}
