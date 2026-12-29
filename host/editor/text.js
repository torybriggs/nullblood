// The level of the editor: its lines, and the history of them. No browser API, so Node tests it.
// The lines stay as the person or the agent wrote them. A change writes only the line of its thing again, so a save gives
// a small difference in git, and comments stay. `engine/level/level.blood` reads the same text and decides what is right.

/** `-0.12345` gives `-0.123`. */
export const short = (x) => String(Math.round(x * 1000) / 1000 || 0)

const words = (row) => {
  const at = row.search(/(^|\s)\/\//)
  return { all: (at < 0 ? row : row.slice(0, at)).split(/\s+/).filter(Boolean), note: at < 0 ? '' : row.slice(at).trim() }
}
const NUMBER = '-?(?:\\d+\\.?\\d*|\\.\\d+)'
const isNumber = (word) => new RegExp(`^${NUMBER}$`).test(word ?? '')
const isPoint = (word) => new RegExp(`^${NUMBER},${NUMBER}$`).test(word ?? '')

/**
 * The kinds as the game gives them (`Kinds` in `engine/level/kinds.blood`): a map with `flat` (a 2D game) and
 * `ground(x, z)`, the height of the land. Each kind has its values.
 */
export function readKinds({ flat, list, fields, levels }, ground = () => 0) {
  const kinds = new Map(list.map((k) => [k.name, { ...k, fields: fields.slice(k.first, k.first + k.count).map((f) => ({ ...f, words: f.words ? f.words.split(' ') : [] })) }]))
  kinds.flat = flat
  kinds.ground = ground
  return { kinds, levels }
}

/** One line as a thing: `{ kind, name, at, turn, scale, land, values, note }`. `land`: it stands on the land. `null` for a comment, an empty line or an unknown kind. */
export function readRow(row, kinds) {
  const { all, note } = words(row)
  const kind = kinds.get(all[0])
  if (!kind) return null
  const thing = { kind: kind.name, name: '', at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], land: false, values: {}, note }
  const knows = (word) => (!kind.one && ['at', 'turn', 'scale'].includes(word)) || kind.fields.some((f) => f.name === word)
  let i = 1
  if (!kind.one && all.length > 1 && !knows(all[1])) thing.name = all[i++]
  while (i < all.length) {
    const key = all[i++]
    if (!knows(key)) continue
    if (!kind.one && ['at', 'turn', 'scale'].includes(key)) {
      const v = []
      while (v.length < 3 && isNumber(all[i])) v.push(Number(all[i++]))
      if (v.length === 3 && !kinds.flat) { thing[key] = v; if (key === 'at') thing.land = false }
      else if (v.length === 2 && kinds.flat && key !== 'turn') thing[key] = [...v, key === 'at' ? 0 : 1]
      else if (v.length === 2 && key === 'at') { thing.at = [v[0], kinds.ground(...v), v[1]]; thing.land = true }
      else if (v.length === 1 && key === 'turn') thing.turn = kinds.flat ? [0, 0, v[0]] : [0, v[0], 0]
      else if (v.length === 1 && key === 'scale') thing.scale = [v[0], v[0], v[0]]
    } else if (kind.fields.find((f) => f.name === key).sort === 'Path') {
      const from = i
      while (isPoint(all[i])) i++
      if (i > from) thing.values[key] = all.slice(from, i).join(' ')
    } else if (i < all.length) thing.values[key] = all[i++]
  }
  return thing
}

/** A thing as one line. The parts have three spaces between them, and the places of the things make a column: that of `like`, a line of the file. */
export function writeRow(t, kinds, like = '') {
  const kind = kinds.get(t.kind)
  const parts = []
  if (!kind.one) {
    parts.push(`at ${(kinds.flat ? t.at.slice(0, 2) : t.land ? [t.at[0], t.at[2]] : t.at).map(short).join(' ')}`)
    const [x, y, z] = t.turn.map(short)
    if (kinds.flat) { if (z !== '0') parts.push(`turn ${z}`) }
    else if (x !== '0' || z !== '0') parts.push(`turn ${x} ${y} ${z}`)
    else if (y !== '0') parts.push(`turn ${y}`)
    const [a, b, c] = t.scale.map(short)
    if (kinds.flat) { if (a !== '1' || b !== '1') parts.push(a === b ? `scale ${a}` : `scale ${a} ${b}`) }
    else if (a !== '1' || b !== '1' || c !== '1') parts.push(a === b && b === c ? `scale ${a}` : `scale ${a} ${b} ${c}`)
  }
  for (const [key, word] of Object.entries(t.values)) if (word !== '') parts.push(`${key} ${word}`)
  const head = t.name ? `${t.kind.padEnd(7)} ${t.name}` : t.kind
  const column = kind.one ? 9 : like.search(/\sat\s/) + 1 || 17
  return [head.padEnd(column - 1) + ' ' + parts.join('   '), t.note].filter(Boolean).join('   ').trimEnd()
}

/** The word of a value in the text for a number of the panel. */
export function word(field, value) {
  if (field.sort === 'Switch' || field.sort === 'Choice') return field.words[value] ?? field.words[0]
  if (field.sort === 'Color') return `#${Math.round(value).toString(16).padStart(6, '0')}`
  if (field.sort === 'Link' || field.sort === 'Word') return String(value || '').trim().replace(/[\s"]+/g, '_')
  if (field.sort === 'Path') return value.map((p) => p.map(short).join(',')).join(' ')
  return short(value)
}

/** The value of a thing for the panel: a number, the text of a link or a word, or the corners of a path. */
export function value(thing, field) {
  const w = thing.values[field.name]
  if (field.sort === 'Link' || field.sort === 'Word') return w ?? ''
  if (field.sort === 'Path') return (w ?? field.words.join(' ')).split(' ').filter(Boolean).map((p) => p.split(',').map(Number))
  if (w === undefined) return field.start
  if (field.sort === 'Switch' || field.sort === 'Choice') return Math.max(0, field.words.indexOf(w))
  if (field.sort === 'Color') return parseInt(w.slice(1), 16) || 0
  return Number(w) || 0
}

const LIMIT = 200

/**
 * The open level. A row is `{ id, raw, thing }` and never changes: an edit makes a new one, so a step of the history is
 * only a list. `begin` starts a step, and all edits up to the next `begin` belong to it.
 */
export function createLevel(text, kinds) {
  let ids = 0
  const row = (raw, id = ++ids) => ({ id, raw, thing: readRow(raw, kinds) })
  const read = (all) => all.split('\n').map((raw) => row(raw))
  let rows = read(text)
  let back = []
  let next = []
  let kept = [] // `next` at the start of this step.
  let picked = [] // The ids of the selected things.
  let version = 0

  const state = () => ({ rows, picked })
  const go = (from, to) => {
    if (!from.length) return false
    to.push(state());
    ({ rows, picked } = from.pop())
    version++
    return true
  }
  const change = (list) => { rows = list; next = []; version++ }
  const find = (id) => rows.find((r) => r.id === id)
  const write = (id, thing, like = rows.find((r) => r.thing && !kinds.get(r.thing.kind).one)?.raw) => ({ id, raw: writeRow(thing, kinds, like), thing })

  /** The thing with its new name, and its links to the new names. */
  const join = (t, names) => ({
    ...t, name: names.get(t.name) ?? t.name,
    values: Object.fromEntries(Object.entries(t.values).map(([k, v]) => [k, names.has(v) && kinds.get(t.kind).fields.some((f) => f.name === k && f.sort === 'Link') ? names.get(v) : v])),
  })

  const level = {
    kinds,
    text: () => rows.map((r) => r.raw).join('\n'),
    /** Each change gives a new number. */
    version: () => version,
    rows: () => rows,
    /** The things with a place, in the order of the text: `{ id, ...thing }`. */
    things: () => rows.filter((r) => r.thing && !kinds.get(r.thing.kind).one).map((r) => ({ id: r.id, ...r.thing })),
    get: (id) => { const r = find(id); return r?.thing && { id, ...r.thing } },
    line: (id) => rows.findIndex((r) => r.id === id) + 1,
    picked: () => picked.filter(find),
    pick(list) { picked = [...new Set(list)] },

    begin() {
      if (back.at(-1)?.rows === rows) return // Nothing changed since the last step.
      back.push(state())
      if (back.length > LIMIT) back.shift()
      kept = next
    },
    /** Takes the open step back, as if it never started. */
    cancel() {
      if (!back.length) return
      ({ rows, picked } = back.pop())
      next = kept
      version++
    },
    /** Ends a step that changed nothing, so that undo has no empty step. */
    end() { if (back.at(-1)?.rows === rows) back.pop() },
    undo: () => go(back, next),
    redo: () => go(next, back),
    canUndo: () => back.length > 0,
    canRedo: () => next.length > 0,

    /** `patch` has the parts that change: `{ at, turn, scale, name }`, and `values` for some values. '' takes a value away. */
    set(id, patch) {
      const r = find(id)
      if (!r?.thing) return
      const thing = { ...r.thing, ...patch, values: { ...r.thing.values, ...patch.values } }
      for (const k of Object.keys(thing.values)) if (thing.values[k] === '') delete thing.values[k]
      const raw = writeRow(thing, kinds)
      if (raw === writeRow(r.thing, kinds)) return // The hand-written form stays.
      if (thing.land) thing.at = [thing.at[0], kinds.ground(thing.at[0], thing.at[2]), thing.at[2]]
      const was = r.thing.name
      change(rows.map((o) => {
        if (o === r) return write(id, thing, r.raw)
        // A new name goes to the things that point at it.
        const links = was && was !== thing.name && o.thing ? kinds.get(o.thing.kind).fields.filter((f) => f.sort === 'Link' && o.thing.values[f.name] === was) : []
        return links.length ? write(o.id, { ...o.thing, values: { ...o.thing.values, ...Object.fromEntries(links.map((f) => [f.name, thing.name])) } }) : o
      }))
    },
    /** The settings of a kind such as `sun`: its thing, or the start values if the text does not have it. */
    one(kind) {
      const r = rows.find((o) => o.thing?.kind === kind)
      return r ? { id: r.id, ...r.thing } : { id: 0, ...readRow(kind, kinds) }
    },
    setOne(kind, values) {
      const { id } = level.one(kind)
      if (id) return level.set(id, { values })
      const thing = { ...readRow(kind, kinds), values }
      const last = rows.findLastIndex((r) => r.thing && kinds.get(r.thing.kind).one)
      const at = last >= 0 ? last + 1 : rows.findIndex((r) => r.raw.trim()) < 0 ? rows.length : rows.findIndex((r) => r.raw.trim())
      change([...rows.slice(0, at), write(++ids, thing), ...rows.slice(at)])
    },
    /** Puts new things after the row `after`, or after the last thing. The answer has their ids. */
    add(things, after) {
      const last = rows.findLastIndex((r) => (after ? r.id === after : r.thing))
      const at = last >= 0 ? last + 1 : rows.at(-1)?.raw === '' ? rows.length - 1 : rows.length
      const made = things.map((t) => write(++ids, { name: '', at: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], values: {}, note: '', ...t }))
      change([...rows.slice(0, at), ...made, ...rows.slice(at)])
      return made.map((r) => r.id)
    },
    /** Copies things. A copy of a thing with a name gets a free name, and links between the copied things stay between the copies. */
    copy(list) {
      const made = list.map((id) => find(id).thing)
      const names = new Map()
      for (const t of made) if (t.name) names.set(t.name, level.freeName(t.name, [...names.values()]))
      return level.add(made.map((t) => join(t, names)), list.length === 1 ? list[0] : undefined)
    },
    /** The things in some lines of text, and a paste of them with free names. */
    read: (text) => text.split('\n').map((raw) => readRow(raw, kinds)).filter((t) => t && !kinds.get(t.kind).one),
    paste(things) {
      const names = new Map()
      for (const t of things) if (t.name) names.set(t.name, level.freeName(t.name, [...names.values()]))
      return level.add(things.map((t) => join(t, names)))
    },
    remove(list) {
      const gone = new Set(list)
      const names = new Set(rows.filter((r) => gone.has(r.id) && r.thing.name).map((r) => r.thing.name))
      change(rows.filter((r) => !gone.has(r.id)).map((r) => {
        const dead = r.thing ? kinds.get(r.thing.kind).fields.filter((f) => f.sort === 'Link' && names.has(r.thing.values[f.name])) : []
        if (!dead.length) return r
        const values = { ...r.thing.values }
        for (const f of dead) delete values[f.name]
        return write(r.id, { ...r.thing, values })
      }))
      picked = picked.filter((id) => !gone.has(id))
    },
    /** The name if no thing has it. `gate` is in use: `gate2`. */
    freeName(name, more = []) {
      const used = new Set([...rows.map((r) => r.thing?.name), ...more])
      if (!used.has(name)) return name
      const [, stem, end] = /^(.*?)(\d{0,9})$/.exec(name)
      let n = Number(end || 1) + 1
      while (used.has(stem + n)) n++
      return stem + n
    },
    /** The land is a different one: each thing on it gets its height again. The text stays. */
    settle() { rows = rows.map((r) => (r.thing?.land ? { ...r, thing: { ...r.thing, at: [r.thing.at[0], kinds.ground(r.thing.at[0], r.thing.at[2]), r.thing.at[2]] } } : r)) },
    /** Takes a full new text, for example after a change of the file. It is one step of the history. */
    replace(text) {
      level.begin()
      const old = rows
      // An equal line keeps its id, so the selection stays.
      const free = new Map()
      for (const r of old) { if (!free.has(r.raw)) free.set(r.raw, []); free.get(r.raw).push(r) }
      change(text.split('\n').map((raw) => free.get(raw)?.shift() ?? row(raw)))
    },
  }
  return level
}
