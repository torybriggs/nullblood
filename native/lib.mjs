// The two hosts for a test: the same input for `nullblood GAME --agent` and for `game.wasm` in Node.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../tools/lib/files.mjs'
import { applyInput } from '../host/input.js'
import { loadGame } from '../host/wasm.js'

export const system = process.platform === 'darwin' ? 'mac' : 'linux'
export const out = join(root, '.build/native', system)
/** Where `native/linux` puts the build on the other computer. */
export const REMOTE = `${process.env.LINUX_FOLDER ?? 'nullblood-native'}/nullblood`
export const libraries = { mac: 'dylib', linux: 'so' }

/** The games on the start screen: the showcase games, then the others of the gallery. A page of an editor needs the browser. */
export function shelf() {
  const { show, games, made } = JSON.parse(readFileSync(join(root, 'site/games.json')))
  return [...show, ...games, ...made].filter((game) => !game.open)
}

/** What a host does in a run: `['open', ...]`, `['event', e]`, `['step', n]`, `['draw', alpha]`, `['snap']`, `['shot', file]`. `looks` are ticks. At the last tick the input comes first, as in `tools/play`. */
export function acts({ seed, quality, ticks, start }, events, looks = [], look = ['snap']) {
  const list = [['open', seed, quality, ...start.screen], ['pace', -1], ['draw', 0]]
  const stops = [...new Set([...looks, ...events.map((e) => e[0]), ticks])].filter((t) => t <= ticks).sort((a, b) => a - b)
  let at = 0, index = 0
  for (const stop of stops) {
    if (stop > at) list.push(['step', stop - at])
    at = stop
    const see = () => { if (looks.includes(at)) list.push(typeof look === 'function' ? look(at) : look) }
    if (at < ticks) see()
    const from = index
    for (; events[index]?.[0] === at; index++) list.push(['event', events[index].slice(1)])
    if (at === ticks && index > from) list.push(['step', 0])
    if (at === ticks) see()
  }
  list.push(['draw', 0], ['snap'])
  return list
}

const line = ([name, ...rest]) => {
  if (name !== 'event') return [name, ...rest].join(' ')
  const [event] = rest
  if (event[0] === 'screen') return ['resize', ...event[1]].join(' ')
  const kind = typeof event[0] === 'number' ? 'pointer' : typeof event[1] === 'number' ? 'tune' : 'key'
  return [kind, ...event.map((v) => typeof v === 'boolean' ? +v : v)].join(' ')
}

/** Runs the desktop host, here or on another computer (`on` is its name for ssh). The answer has each line of its output. */
export async function runNative(game, list, { gpu = false, on } = {}) {
  const args = [game, '--agent', ...(gpu ? [] : ['--no-gpu'])]
  // A person uses the other computer. With `--seconds` the host catches each fault and shows no dialog, and there is no core file, so no alert.
  const child = on ? spawn('ssh', ['-o', 'BatchMode=yes', on, `ulimit -c 0; exec ${REMOTE}/nullblood ${args.join(' ')} --seconds 110`]) : spawn(join(out, 'nullblood'), args)
  const read = async (from) => { let all = ''; for await (const part of from.setEncoding('utf8')) all += part; return all }
  const end = new Promise((resolve, reject) => { child.on('error', reject); child.on('close', (code, signal) => resolve(code ?? signal)) })
  child.stdin.on('error', () => {}) // The host stopped. Its exit code says why.
  child.stdin.end(list.map(line).join('\n') + '\n')
  const [text, problems, code] = await Promise.all([read(child.stdout), read(child.stderr), end])
  if (code !== 0) throw Error(`nullblood ${game}: ${problems.trim() || `exit ${code}`}`)
  return text.trim().split('\n').map((l) => JSON.parse(l))
}

/** The hash of all that a game gives to its host. `native/src/agent.c` has the same. */
function streamHash() {
  let a = 0x811c9dc5, b = 0x9e3779b9
  const mix = (word) => {
    a = Math.imul(a ^ word, 0x01000193)
    b = Math.imul(b ^ word, 0x85ebca6b)
    b ^= b >>> 15
  }
  const hex = (v) => (v >>> 0).toString(16).padStart(8, '0')
  return {
    words(list) { for (const w of list) mix(w) },
    bytes(list) { for (const w of list) mix(w); mix(list.length) },
    text: () => hex(a) + hex(b),
  }
}

/** Runs `game.wasm` in Node. The answer has the same form as that of `runNative`. */
export async function runNode(game, list, { file = join(root, 'dist', game, 'game.wasm') } = {}) {
  if (!existsSync(file)) throw Error(`run tools/build ${game} first`)
  const stream = streamHash()
  const sim = await loadGame(readFileSync(file), (memory, at, count, staging, stagingCount) => {
    stream.words(new Uint32Array(memory, at, count))
    stream.words(new Uint32Array(memory, staging, stagingCount))
  }, (state, cues) => { stream.bytes(state); stream.bytes(cues) })
  const answers = []
  for (const [name, ...v] of list) {
    if (name === 'open') sim.open(v[0], v[1], v.slice(2))
    else if (name === 'pace') sim.paceStart(v[0])
    else if (name === 'draw') sim.draw(v[0])
    else if (name === 'step') sim.step(v[0])
    else if (name === 'event') applyInput(sim, v[0])
    else if (name === 'snap') { const { tick, input, state } = sim.snapshot(); answers.push({ tick, input, state, stream: stream.text() }) }
  }
  return answers
}
