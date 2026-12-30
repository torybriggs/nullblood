// The tick on an event is the number of completed steps before the change.
// A run of unchanged input costs one event, whether it lasts one tick or a million.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DEVICES, root } from '../lib/files.mjs'

export function uint(text, label, min = 0, max = 0xffffffff) {
  if (!/^\d+$/.test(text) || +text < min || +text > max) throw Error(`invalid ${label}: ${text}`)
  return +text
}

function point(text, width, height) {
  const m = /^([\d.]+),([\d.]+)(px)?$/.exec(text)
  if (m) {
    const x = Number(m[1]) / (m[3] ? width : 1), y = Number(m[2]) / (m[3] ? height : 1)
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) return [x, y]
  }
  throw Error(`invalid point "${text}", use x,y in 0..1 or x,ypx`)
}

const aliases = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  jump: 'Space', space: 'Space', enter: 'Enter', esc: 'Escape', shift: 'ShiftLeft' }

// Physical names have one source. Dynamic game names can opt out of the literal check with :name.
export const physical = new Set(readFileSync(join(root, 'engine/core/input.blood'), 'utf8')
  .split('pub enum Key {')[1].split('}')[0].match(/\w+/g))
physical.delete('Unbound')

/** Motions add up until the tick (`Input.signal`): `20 mouseX=-8` moves 8 px in each of the 20 ticks, `1 wheel=1` is one step. */
const MOTION = /^:?(?:mouse[XY]|wheel)(?:=|$)/
const RANGES = ['pad', 'pad2'].flatMap((pad) => ['X', 'Y', 'RX', 'RY', 'LT', 'RT'].map((part) => pad + part))

export function bindings(game) {
  const dir = join(root, 'games', game)
  const names = new Set(['mouseX', 'mouseY', 'wheel', ...RANGES])
  for (const file of readdirSync(dir, { recursive: true })) {
    if (!file.endsWith('.blood') || file.endsWith('_tests.blood')) continue
    const source = readFileSync(join(dir, file), 'utf8')
    for (const m of source.matchAll(/\.(?:action|axis)\s*\(\s*"(\w+)"/g)) names.add(m[1])
    for (const m of source.matchAll(/\.(\w+)\b/g)) if (physical.has(m[1])) names.add(m[1])
  }
  return names
}

function keys(token, names) {
  if (token === '-' || token === 'idle' || token === 'wait') return []
  if (physical.has(token)) return [token]
  if (/^(?:Key|Digit|Pad|Arrow|Numpad|Mouse|F\d)/.test(token)) throw Error(`unknown physical key "${token}"`)
  const m = /^:?([a-zA-Z_]\w*)(?:=(-?[\d.]+(?:e-?\d+)?))?$/.exec(token)
  if (!m || token.length > 63 || (m[2] && !MOTION.test(token) && !(Math.abs(Number(m[2])) <= 1))) throw Error(`invalid input "${token}"`)
  // Names go to Input.action. Common names also operate bare-key games.
  const code = Object.hasOwn(aliases, token) ? aliases[token] : null
  if (code) {
    if (!names.has(code) && !names.has(token)) console.error(`warning: no literal binding for ${token} or ${code} in game sources`)
    return [code, ':' + token]
  }
  if (token.startsWith(':')) return [token]
  if (!names.has(m[1])) throw Error(`unknown input "${token}", use a physical key, a literal action/axis or :name for a dynamic binding`)
  return [':' + token]
}

/** `--size 960x540`: the width and the height of the page in CSS pixels. */
export function sizeOf(text) {
  const size = text.split('x').map((n) => uint(n, 'size', 1, 8192))
  if (size.length !== 2) throw Error('use --size WxH, such as --size 960x540')
  return size
}

/** `--tune exposure=0.8,level=2` as events before the first tick: `[0, knob, value]`. The game refuses a name that it does not have. */
export function tunes(text = '') {
  return text.split(',').filter(Boolean).map((pair) => {
    const [, name, value] = /^([^=]+)=(-?[\d.]+(?:e[+-]?\d+)?)$/i.exec(pair) ?? []
    if (!Number.isFinite(Number(value ?? NaN))) throw Error(`invalid knob "${pair}", use --tune name=number,name=number`)
    return [0, name, Number(value)]
  })
}

/** The input events of a benchmark case. The knob `bench` starts the worst moment. */
export function inputs(c) {
  const { events } = script(c.play, 'desktop', c.game, [c.width, c.height])
  return c.bench ? [[0, 'bench', c.bench], ...events] : events
}

/** A line `device phone` in the script gives its screen. A `device` from the caller wins. */
export function script(source, device, game, size) {
  if (existsSync(source)) source = readFileSync(source, 'utf8')
  else if (source.endsWith('.play')) throw Error(`no script at ${source}`)
  const lines = source.replace(/#.*/g, '').split(/[;\n]/).map(line => line.trim()).filter(Boolean)
  const own = lines.filter(line => /^device\b/.test(line)).map(line => line.slice(6).trim())
  if (own.length > 1) throw Error('use one device line in a script')
  device ??= own[0] ?? 'desktop'
  for (const name of [device, ...own]) if (!Object.hasOwn(DEVICES, name)) throw Error(`unknown device "${name}", use ${Object.keys(DEVICES).join(', ')}`)
  const [width, height] = size ?? DEVICES[device]
  const names = bindings(game)
  const events = [], expects = []
  let ticks = 0, held = new Set()
  for (const line of lines) {
    if (/^device\b/.test(line)) continue
    if (line.startsWith('expect ')) { expects.push(line); continue }
    const m = /^(\d+)(?:\s+(.+))?$/.exec(line)
    if (!m) throw Error(`bad script line "${line}", use N action+action`)
    const n = uint(m[1], 'duration', 1)
    if (ticks + n > 0xffffffff) throw Error('script is too long')
    const next = new Set()
    let id = 0
    for (const token of (m[2] || '-').split(/\s*\+\s*/)) {
      const [kind, ...words] = token.split(/\s+/)
      if (!['tap', 'hold', 'drag'].includes(kind)) {
        for (const code of keys(token, names)) {
          if (MOTION.test(code)) for (let i = 0; i < n; i++) events.push([ticks + i, code, true])
          else next.add(code)
        }
        continue
      }
      const mouse = words.at(-1) === 'mouse' ? [!!words.pop()] : [] // The last value of the event: true, or nothing for a finger.
      const [start, end, extra] = words
      if (!start || extra || !!end !== (kind === 'drag') || (end && n < 2)) throw Error(`bad gesture "${token}"`)
      const a = point(start, width, height), b = end ? point(end, width, height) : a
      id++
      events.push([ticks, id, ...a, width, height, true, ...mouse])
      if (end) {
        for (let i = 1; i < n; i++) {
          const at = a.map((v, j) => v + (b[j] - v) * i / (n - 1))
          events.push([ticks + i, id, ...at, width, height, true, ...mouse])
        }
      }
      events.push([ticks + (kind === 'tap' ? 1 : n), id, ...b, width, height, false, ...mouse])
    }
    for (const code of held) if (!next.has(code)) events.push([ticks, code, false])
    for (const code of next) if (!held.has(code)) events.push([ticks, code, true])
    held = next
    ticks += n
  }
  for (const code of held) events.push([ticks, code, false])
  return { device, ticks, events: events.sort((a, b) => a[0] - b[0]), expects }
}

export function shotTicks(text, ticks) {
  if (!text) return [ticks]
  if (text.startsWith('every:')) {
    const step = uint(text.slice(6), 'shot interval', 1)
    if (ticks / step > 10000) throw Error('use a larger shot interval')
    const list = []
    for (let i = 0; i < ticks; i += step) list.push(i)
    return [...list, ticks]
  }
  return [...new Set(text.split(',').flatMap(t => {
    const [, from, to, step = '1'] = /^(\d+)-(\d+)(?::(\d+))?$/.exec(t) ?? []
    if (!from) return uint(t, 'shot tick')
    const list = [], end = uint(to, 'shot tick', +from), by = uint(step, 'shot interval', 1)
    if ((end - from) / by > 10000) throw Error('use a larger shot interval')
    for (let i = +from; i <= end; i += by) list.push(i)
    return list
  }))].sort((a, b) => a - b)
}
