import { readFileSync } from 'node:fs'
import { DEVICES } from '../lib/files.mjs'
import { newRecord } from '../lib/old.mjs'
import { uint, script, shotTicks, sizeOf, tunes } from './script.mjs'
import { hash } from '../../host/wasm.js'

/** The keys of a version 1 log that the engine knew at that time. It ignored all others. */
const FIRST_KEYS = /^(:.*|Arrow(Left|Right|Up|Down)|Space|Enter|Escape|Tab|Backspace|(Shift|Control|Alt)(Left|Right)|Key[A-Z]|Digit\d|Pad[A-Z]\w*)$/

export function readLog(file, game) {
  const log = newRecord(JSON.parse(readFileSync(file, 'utf8')))
  if (![1, 2].includes(log.version) || log.game !== game || !Array.isArray(log.events)) throw Error(`expected a version 1 or 2 log for ${game}`)
  if (uint(log.ticks, 'ticks') !== log.ticks) throw Error('expected an integer tick count')
  if (log.trace && log.trace.length !== log.ticks + 1) throw Error('incomplete replay trace')
  let last = 0
  for (const e of log.events) {
    const key = e.length === 3 && typeof e[1] === 'string' && e[1].length <= 64
    const pointer = (e.length === 7 || (e.length === 8 && typeof e[6] === 'boolean')) && Number.isInteger(e[1]) && e.slice(2, 6).every(Number.isFinite) && e[4] > 0 && e[5] > 0
    const valid = ((key || pointer) && typeof e.at(-1) === 'boolean') || (key && Number.isFinite(e[2]))
      || (e.length === 3 && e[1] === 'screen' && e[2]?.length === 7 && e[2].every(Number.isFinite))
    if (!valid || !Number.isInteger(e[0]) || e[0] < last || e[0] > log.ticks) {
      throw Error(`bad event after tick ${last}: ${JSON.stringify(e)}`)
    }
    last = e[0]
  }
  if (log.version === 1) log.events = log.events.filter(e => typeof e[1] !== 'string' || typeof e[2] !== 'boolean' || FIRST_KEYS.test(e[1]))
  return log
}

export function plan(game, o) {
  if (!/^\w+$/.test(game)) throw Error(`invalid game name "${game}"`)
  if (o.script && o.replay) throw Error('use either --script or --replay')
  if (o.tune && o.replay) throw Error('a recording has its own knobs: use --tune with --script')
  if (o.headless && o.compare) throw Error('--compare needs Chrome, remove --headless')
  const saved = o.replay && readLog(o.replay, game)
  // The rules can read the screen (`Input.screen`), so a replay has the one of its recording, with each turn. `--size` and `--device` give another one for the full run.
  // An old recording does not say its start: then they give only that.
  const own = !saved?.start?.screen || (o.size === undefined && o.device === undefined), was = own ? saved?.start?.screen : undefined
  const size = was ? [Math.round(was[0] / was[2]), Math.round(was[1] / was[2])] : o.size !== undefined ? sizeOf(o.size) : o.device ? undefined : saved?.size
  const log = saved || script(o.script ?? (o.shots ? '' : '60 idle'), o.device, game, size)
  const device = o.device ?? log.device ?? 'desktop'
  if (!Object.hasOwn(DEVICES, device)) throw Error('unknown device ' + device)
  const seed = uint(o.seed ?? saved?.seed ?? '1', 'seed')
  if (saved && seed !== saved.seed) throw Error('replay must use the saved seed')
  const quality = uint(o.quality ?? saved?.quality ?? (device.startsWith('phone') ? 1 : 2), 'quality', 0, 3)
  const scale = Number(o.scale ?? was?.[2] ?? (o.device ? null : saved?.scale) ?? Math.min(2, DEVICES[device][2]))
  if (!(scale > 0 && scale <= 4)) throw Error('scale must be in (0,4]')
  if (o.at !== undefined && !/^\d+$/.test(o.at)) throw Error(`--at takes one tick, and the run stops there. For the moments use --shots ${o.at}`)
  const shots = shotTicks(o.at ?? o.shots, log.ticks)
  const ticks = o.at === undefined ? Math.max(log.ticks, shots.at(-1)) : shots[0]
  if (saved && ticks > saved.ticks) throw Error('shot beyond the replay')
  const sized = ([w, h, dpr = 1, ...safe]) => [Math.round(w / dpr * scale), Math.round(h / dpr * scale), scale, ...safe]
  const screen = was && o.scale === undefined ? was : sized(was ?? [...(size ?? DEVICES[device].slice(0, 2)), 1, 0, 0, 0, 0])
  const start = { screen, saved: saved?.start?.saved ?? '', debug: saved?.start?.debug ?? saved?.debug ?? '' }
  const turn = ([tick, name, to]) => own ? [[tick, name, o.scale === undefined ? to : sized(to)]] : []
  const events = saved ? log.events.flatMap((e) => e[1] === 'screen' ? turn(e) : [e]) : [...tunes(o.tune), ...log.events.filter(e => e[0] < ticks)]
  return { saved: ticks === log.ticks ? saved : null, shots, events, expects: o.at === undefined ? log.expects ?? [] : [], info: { game, seed, device, ...size && { size }, start, scale, quality, ticks } }
}

function delta(a, b, path = '', changes = [], most = 6) {
  if (changes.length >= most || Object.is(a, b)) return changes
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) delta(a[k], b[k], path ? path + '.' + k : k, changes, most)
  } else changes.push(`${path} ${JSON.stringify(a)} -> ${JSON.stringify(b)}`)
  return changes
}

/** The fields that are different, as `path old -> new`. */
export const changes = (a, b) => delta(a, b, '', [], 40)

export function compare(expected, got, label) {
  const a = hash(expected), b = hash(got)
  if (a !== b) throw Error(`${label} diverged at tick ${got.tick} (${a} -> ${b}): ${delta(expected, got).join(', ')}`)
}

/** Reads a condition such as `player.score > 10` in a state. The answer is the value that is there and if the condition is true. */
function test(line, { hash, state }) {
  const m = /^(?:expect\s+)?([\w.]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(line)
  if (!m) throw Error(`invalid condition "${line}"`)
  const [, field, op, text] = m
  let want = text
  if (field !== 'hash' || text.startsWith('"')) {
    try { want = JSON.parse(text.replace(/^(-?)\./, '$10.')) } catch {
      if (!/^[\w-]+$/.test(text)) throw Error(`invalid value in "${line}"`)
    }
  }
  const got = field === 'hash' ? hash : field.split('.').reduce((s, k) => s != null && Object.hasOwn(s, k) ? s[k] : undefined, state)
  const numeric = typeof got === 'number' && typeof want === 'number'
  const pass = op === '==' ? got === want : op === '!=' ? got !== want : numeric && (
    op === '>' ? got > want : op === '<' ? got < want : op === '>=' ? got >= want : got <= want)
  return { got, pass: pass && got !== undefined }
}

export const holds = (line, final) => {
  const { got, pass } = test(line, final)
  if (got === undefined) throw Error(`no field for "${line}" in the state`)
  return pass
}

export function checkExpectations(lines, final) {
  const failures = lines.map((line) => [line, test(line, final)]).filter(([, { pass }]) => !pass)
  if (failures.length) throw Error(failures.map(([line, { got }]) => `${line} (got ${JSON.stringify(got)})`).join(', '))
}
