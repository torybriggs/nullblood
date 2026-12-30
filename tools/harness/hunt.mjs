// The search of tools/hunt. An input is always the text of a play script, so a fault is a file that `tools/play` and `tools/test` can run.
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { DEVICES, root } from '../lib/files.mjs'
import { applyInput } from '../../host/input.js'
import { loadGame } from '../../host/wasm.js'
import { noGpu } from '../lib/nogpu.mjs'
import { holds } from './replay.mjs'
import { bindings, physical, script } from './script.mjs'

const STEP = 5 // Ticks between two looks at the state. A trap shows at once.
const KEEP = 24 // Moments with a copy of the memory. The search goes on from these.
const WALK = 3600 // One walk of the search for a player who is caught.
const NEAR = 5 // Caught: all walks stay in this part of the way that walks from other moments make.
const MENU_KEYS = ['Escape', 'Enter', 'ArrowUp', 'ArrowDown'] // The pause of the engine reads them in each game.
const MENU = /^(Escape|Enter|Tab|KeyP|KeyR|mouse[XY]|wheel)$|pause|menu|restart|again|mute|debug/i // A caught player must come out without a menu.

/** A small random generator, so that a search can run again. */
export function luck(seed) {
  let a = seed >>> 0
  const next = () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 }
  return { next, pick: (list) => list[Math.floor(next() * list.length)], int: (a, b) => a + Math.floor(next() * (b - a + 1)) }
}

/** One game in Node with its picture, and a way back to an earlier moment. */
export async function open(game, device, seed) {
  const g = await loadGame(readFileSync(join(root, 'dist', game, 'game.wasm')), noGpu)
  const [w, h, dpr] = DEVICES[device], scale = Math.min(2, dpr)
  g.open(seed, 1, [w * scale, h * scale, scale, 0, 0, 0, 0])
  return {
    ...g,
    copy: () => new Uint8Array(g.exports.memory.buffer).slice(),
    back(bytes) {
      const { memory } = g.exports, more = bytes.length - memory.buffer.byteLength
      if (more > 0) memory.grow(more >> 16)
      const all = new Uint8Array(g.exports.memory.buffer)
      all.set(bytes)
      all.fill(0, bytes.length) // Memory that came later.
    },
  }
}

/** Each value of the state by its path. */
export function* leaves(value, path = '') {
  if (value && typeof value === 'object') for (const k of Object.keys(value)) yield* leaves(value[k], path ? `${path}.${k}` : k)
  else yield [path, value]
}
export const CLOCK = /(^|\.)(t|tick|ticks|tic|time|clock|age|since|idle|frame)$|_(t|at|tick|time)$/
/** Where the player is: the fields `x`, `y` and `z` of the state, and the word or number of the room. Not in the pause. */
const place = ({ x, y = 0, z = 0, room, level, menu }) => Number.isFinite(x) && !menu ? { at: [x, y, z], room: room ?? level } : null

/** The kind of a state: words and small numbers as they are, others by their size only, and no clocks. Long lists count by their length. */
function kind(state) {
  const parts = []
  for (const [k, v] of leaves(state)) {
    if (CLOCK.test(k) || /\.\d\d/.test(k)) continue
    parts.push(typeof v !== 'number' ? String(v).slice(0, 20) : Number.isInteger(v) && Math.abs(v) < 32 ? v : Math.sign(v) * Math.round(Math.log2(1 + Math.abs(v))))
  }
  return parts.join()
}
const still = (state) => JSON.stringify([...leaves(state)].filter(([k]) => !CLOCK.test(k)))

/** A stored play as the lines of its input, with its screen. */
export function stored(file) {
  const lines = readFileSync(file, 'utf8').replace(/#.*/g, '').split(/[;\n]/).map((l) => l.trim()).filter(Boolean)
  return { device: lines.find((l) => l.startsWith('device '))?.slice(7).trim() ?? 'desktop', lines: lines.filter((l) => !/^(expect|device) /.test(l)) }
}

/** Runs the text from the moment where the game is. `look(tick)` runs each few ticks and at the end, and `mark(tick)` at each tick of `marks`. The answer is what went wrong. */
export function play(g, text, device, name, rules, look = () => {}, marks = [], mark = () => {}) {
  const { events, ticks } = script(text, device, name)
  let i = 0
  const broken = () => {
    const snapshot = g.snapshot()
    for (const [k, v] of leaves(snapshot.state)) if (v === null || (typeof v === 'number' && !Number.isFinite(v))) return `not a number: ${k}`
    for (const rule of rules) if (!holds(rule, { state: snapshot.state })) return `rule ${rule}`
  }
  try {
    for (let at = 0; at < ticks;) {
      while (events[i]?.[0] <= at) applyInput(g, events[i++].slice(1))
      const next = Math.min(ticks, events[i]?.[0] ?? ticks, marks.find((t) => t > at) ?? ticks, at - at % STEP + STEP)
      g.step(next - at)
      at = next
      if (marks.includes(at)) mark(at)
      if (at % STEP && at !== ticks) continue
      const what = broken()
      if (what) return { what }
      if (at % 30 === 0) g.draw(0)
      look(at)
    }
    while (i < events.length) applyInput(g, events[i++].slice(1))
  } catch (e) {
    const [, field] = /"(\w+)":\s*-?(?:NaN|inf)/i.exec(e.message) ?? [] // `state` of the game is not JSON then.
    return field ? { what: `not a number: ${field}` } : { what: e.message, trap: true }
  }
}

/** Lines with no input that follow each other are one line. */
const joined = (lines) => lines.reduce((list, line) => {
  const n = /^(\d+) idle$/.exec(line)?.[1], last = n && /^(\d+) idle$/.exec(list.at(-1))?.[1]
  return last ? list.with(-1, `${Number(last) + Number(n)} idle`) : [...list, line]
}, [])

/** Shorter text with the same fault: fewer lines, less input, fewer things in a line, then fewer ticks. `bad(text)` runs from the start. */
async function shrink(text, bad, tries = 500) {
  let lines = text.split('\n')
  const check = async (list) => list.length > 0 && tries-- > 0 && await bad(list.join('\n'))
  for (let size = Math.ceil(lines.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let at = 0; at < lines.length;) {
      const less = lines.toSpliced(at, size)
      if (await check(less)) lines = less; else at += size
    }
  }
  for (let i = 0; i < lines.length; i++) { // The time of a line can count when its input does not.
    const less = lines.with(i, lines[i].replace(/ .*/, ' idle'))
    if (less[i] !== lines[i] && await check(less)) lines = less
  }
  lines = joined(lines)
  for (let i = 0; i < lines.length; i++) {
    const parts = () => /^(\d+) (.*)$/.exec(lines[i])
    for (const token of parts()[2].split('+')) {
      const rest = parts()[2].split('+').filter((t) => t !== token).join('+') || 'idle'
      const less = lines.with(i, `${parts()[1]} ${rest}`)
      if (rest !== parts()[2] && await check(less)) lines = less
    }
    for (let n = Number(parts()[1]), cut = n >> 1; cut > 0 && tries > 0;) {
      const less = lines.with(i, `${n - cut} ${parts()[2]}`)
      if (await check(less)) { lines = less; n -= cut; cut = Math.min(cut, n >> 1) } else cut >>= 1
    }
  }
  return lines.join('\n')
}

/**
 * Is a player caught? The state changes, but the player does not come away from a place. Walks of 60 s start from each moment. A player is caught when the best of
 * nine walks stays in 1/5 of the best of three walks from the moment in the middle.
 * One walk holds one thing for 1 to 4 s, as a person does who looks for the way. Another room is `span` away.
 */
export function outside({ g, game, moments, rules, rand, hands, span, limit }) {
  let ticks = 0
  const point = () => `${rand.next().toFixed(2)},${rand.next().toFixed(2)}`
  const at = (m) => { g.back(m.bytes); return place(g.snapshot().state) }
  /** The answer is a fault of the game. */
  function walk(w) {
    const start = at(w.m), text = ['1 idle'], touch = !hands.length || rand.next() < 0.4
    for (let left = WALK - 1; left > 1;) {
      const hold = Math.min(left - 2, rand.pick([60, 120, 240])), tap = Math.min(6, left - hold)
      if (hold > 1) text.push(touch ? `${hold} ${rand.pick(['hold', `drag ${point()}`])} ${point()}` : `${hold} ${rand.pick(hands)}`)
      text.push(touch ? `${tap} tap ${point()}` : `${tap} ${rand.pick(hands)}`)
      left -= tap + (hold > 1 ? hold : 0)
    }
    const fault = play(g, text.join('\n'), w.m.device, game, rules, () => {
      ticks += STEP
      const p = place(g.snapshot().state)
      if (p) w.far = Math.max(w.far, p.room === start.room ? Math.hypot(...p.at.map((v, i) => v - start.at[i])) : span)
    })
    w.walks++
    return fault && { fault, text: `${w.m.text}\n${text.join('\n')}`, device: w.m.device, ticks, places: from.length }
  }
  const from = moments.filter(at).map((m) => ({ m, far: 0, walks: 0 }))
  for (let round = 0; round < 3; round++) for (const w of from) {
    if (ticks >= limit) break
    const fault = walk(w)
    if (fault) return fault
  }
  const known = from.filter((w) => w.walks).sort((a, b) => a.far - b.far)
  const normal = known[known.length >> 1]?.far ?? 0
  for (const w of known.filter((w) => w.far < normal / NEAR)) {
    while (w.walks < 9 && w.far < normal / NEAR) {
      const fault = walk(w)
      if (fault) return fault
    }
    if (w.far >= normal / NEAR) continue
    const what = `caught at ${at(w.m).at.map((v) => v.toFixed(1))}: walks of 60 s come ${w.far.toFixed(1)} away, from other moments ${normal.toFixed(1)}`
    return { what, text: w.m.text, device: w.m.device, ticks, places: known.length, far: known.map((w) => w.far) }
  }
  return { ticks, places: known.length, far: known.map((w) => w.far) }
}

/** No key, name or finger is down after this, as at the end of a script. */
function letGo(g) {
  const { down, named, pointers, width, height } = g.snapshot().input
  for (const code of down) applyInput(g, [code, false])
  for (const n of named) if (n.value) applyInput(g, [`:${n.name}`, false])
  for (const p of pointers) if (p.held) applyInput(g, [p.id, p.at.x, p.at.y, width, height, false])
}

export async function hunt({ game, rules, device: first, seed, tries, limit, stuck, plays }) {
  const rand = luck(seed)
  const names = [...bindings(game)]
  const keys = [...new Set([...names.filter((n) => physical.has(n) && !n.startsWith('Pad')), ...MENU_KEYS])], actions = names.filter((n) => !physical.has(n)).map((n) => `:${n}`)
  const point = () => `${rand.next().toFixed(2)},${rand.next().toFixed(2)}`
  /** What is held for some ticks. A game reads fingers, keys or both, so each try selects one way of play. */
  function line(way, n = rand.pick([1, 2, 5, 12, 30, 60, 120])) {
    if (rand.next() < 0.2) return `${n} idle`
    if (way === 'touch') {
      const one = () => rand.pick([`tap ${point()}`, `hold ${point()}`, n > 1 ? `drag ${point()} ${point()}` : `tap ${point()}`])
      return `${n} ${one()}${rand.next() < 0.2 ? `+${one()}` : ''}`
    }
    const from = way === 'keys' ? keys : actions
    return `${n} ${[...new Set([rand.pick(from), ...rand.next() < 0.35 ? [rand.pick(from)] : []])].join('+')}`
  }
  const ways = ['touch', 'touch', 'keys', 'keys', ...actions.length ? ['names'] : []]
  let ticks = 0
  /** Runs from the start in a new game, as `tools/play` does. */
  async function fresh(text, device) {
    const other = await open(game, device, seed)
    const result = play(other, text, device, game, rules, () => { ticks += STEP })
    return { result, game: other }
  }

  const seen = new Set(), faults = []
  let g = await open(game, first, seed)
  let moments = [{ text: '', device: first, bytes: g.copy(), visits: 0 }]
  let tried = 0
  async function report(text, what, device) {
    const head = what.split('\n').slice(0, 2).join() // The kind of trap and its function.
    if (faults.some((f) => f.head === head)) return
    const until = ticks + limit // A long script cannot be shorter in a short time.
    const same = async (t) => ticks < until && (await fresh(t, device)).result?.what.split('\n').slice(0, 2).join() === head
    if (!await same(text)) { faults.push({ head, what: `${what} (only from a copy of the memory, not from the start)`, text: `device ${device}\n${text}` }); return }
    const short = await shrink(text, same)
    faults.push({ head, what, text: `device ${device}\n${short}${what.startsWith('rule ') ? `\nexpect ${what.slice(5)}` : ''}` })
  }
  // The cell of a place is 1/16 of the way between the farthest places, in steps of a factor of 2.
  let low = [0, 0, 0], high = [0, 0, 0]
  function cell(state) {
    const p = place(state)
    if (!p) return kind(state)
    low = low.map((v, i) => Math.min(v, p.at[i])); high = high.map((v, i) => Math.max(v, p.at[i]))
    const size = 2 ** Math.ceil(Math.log2(Math.max(1e-3, ...high.map((v, i) => v - low[i])) / 16))
    return `${kind(state)} ${p.at.map((v) => Math.floor(v / size))}`
  }
  function keep(moment) {
    const c = cell(g.snapshot().state)
    if (seen.has(c)) return
    seen.add(c)
    moments.push({ ...moment, bytes: g.copy(), visits: 0 })
    const old = moments.slice(1, -1).filter((m) => !m.stays)
    if (moments.length > KEEP && old.length) moments.splice(moments.indexOf(old.reduce((best, m) => m.visits > best.visits ? m : best)), 1)
  }

  // Each stored play gives moments along its way, at the ends of its lines. They keep three quarters of the moments, and the end of a play always stays.
  const each = Math.max(2, Math.floor(KEEP * 0.75 / Math.max(1, plays.length)))
  for (const { lines, device } of plays) {
    g = await open(game, device, seed)
    const part = Math.ceil(lines.length / each), cuts = new Map()
    lines.reduce((at, l, i) => { at += parseInt(l); if ((i + 1) % part === 0 || i === lines.length - 1) cuts.set(at, i + 1); return at }, 0)
    const text = (at) => lines.slice(0, cuts.get(at)).join('\n')
    const fault = play(g, lines.join('\n'), device, game, rules, () => { ticks += STEP }, [...cuts.keys()], (at) => {
      const bytes = g.copy()
      letGo(g) // A script lets go at its end.
      keep({ text: text(at), device, stays: cuts.get(at) === lines.length })
      g.back(bytes)
    })
    if (fault) await report(lines.join('\n'), fault.what, device)
  }
  g = await open(game, first, seed)

  const end = ticks + limit
  for (; tried < tries && ticks < end && faults.length < 5; tried++) {
    const from = moments.toSorted((a, b) => a.visits - b.visits || b.text.length - a.text.length)[rand.int(0, Math.min(3, moments.length - 1))]
    from.visits++
    const way = rand.pick(ways), { device } = from
    const text = ['1 idle', ...Array.from({ length: rand.int(3, 14) }, () => line(way))].join('\n')
    g.back(from.bytes)
    const fault = play(g, text, device, game, rules, () => { ticks += STEP })
    const whole = from.text ? `${from.text}\n${text}` : text
    if (fault) {
      await report(whole, fault.what, device)
      if (fault.trap) g = await open(game, device, seed) // A trap leaves the stack of the module in disorder.
    } else keep({ text: whole, device })
  }

  // The same input must give the same run in a new game, and no moment may be a dead end.
  for (const m of moments.toSorted((a, b) => b.text.length - a.text.length).slice(0, 6)) {
    if (!m.text || faults.length >= 5 || seen.size < 2) continue // A game with no input has one kind of state.
    g.back(m.bytes)
    const hash = g.hash(), again = await fresh(m.text, m.device)
    if (again.result) await report(m.text, again.result.what, m.device)
    else if (again.game.hash() !== hash) faults.push({ head: 'different', what: `the second run is different: ${hash}, then ${again.game.hash()}`, text: `device ${m.device}\n${m.text}` })
    const before = still(g.snapshot().state)
    let moved = false
    const every = ['1 idle']
    for (let n = 0; n < stuck; n += 24) every.push(`4 ${rand.pick([...keys, ...actions, `tap ${point()}`, `tap ${point()}`])}`, '20 idle')
    const fault = play(g, every.join('\n'), m.device, game, rules, () => { ticks += STEP; moved ||= still(g.snapshot().state) !== before })
    if (fault) {
      await report(`${m.text}\n${every.join('\n')}`, fault.what, m.device)
      if (fault.trap) g = await open(game, m.device, seed)
    } else if (!moved && !faults.some((f) => f.head === 'stuck')) faults.push({ head: 'stuck', what: `no input changes the state for ${stuck} ticks`, text: `device ${m.device}\n${m.text}` })
  }

  const hands = [...names.filter((n) => physical.has(n) && !n.startsWith('Pad')), ...actions].filter((k) => !MENU.test(k.replace(':', '')) && !/^:pad/.test(k))
  const look = await outside({ g, game, moments: moments.filter((m) => m.text), rules, rand, hands, span: Math.hypot(...high.map((v, i) => v - low[i])), limit })
  ticks += look.ticks
  if (look.fault) await report(look.text, look.fault.what, look.device)
  else if (look.what) faults.push({ head: 'caught', what: look.what, text: `device ${look.device}\n${look.text}` })
  return { faults, ticks, tries: tried, cells: seen.size, places: look.places }
}

/** A table: for each script and each value of the knob, the fields of the last state that the value changes. */
export async function compareKnob(game, plays, knob, values) {
  for (const file of plays) {
    const { device } = script(file, undefined, game)
    const ends = []
    for (const value of values) {
      const g = await open(game, device, 1)
      g.tune(knob, value)
      const fault = play(g, file, device, game, [])
      ends.push(fault ? { fault: fault.what.split('\n')[0] } : Object.fromEntries(leaves(g.snapshot().state)))
    }
    const fields = [...new Set(ends.flatMap(Object.keys))].filter((k) => ends.some((e) => e[k] !== ends[0][k])).slice(0, 8)
    console.log(basename(file, '.play') + (fields.length ? '' : ': no difference'))
    ends.forEach((e, i) => fields.length && console.log(`  ${knob}=${values[i]}  ${fields.map((k) => `${k} ${e[k]}`).join('  ')}`))
  }
}
