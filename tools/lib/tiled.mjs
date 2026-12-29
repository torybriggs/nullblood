// From a map of Tiled to the Blood file of a level. `tools/tiled` has the rules for the person who draws the map.
// The format: https://doc.mapeditor.org/en/stable/reference/json-map-format/
import { gunzipSync, inflateSync } from 'node:zlib'

const LETTERS = '#=%&*+abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?/~^:;<>[]{}()|'
const FLAGS = 0xf0000000 // A turned or mirrored tile.

const properties = (o) => Object.fromEntries((o.properties ?? []).map((p) => [p.name, p.value]))
const kind = (o) => o.type || o.class || ''
const plain = (x) => String(Math.round(x * 1000) / 1000 + 0)
/** One word: a name with a space would be two words in the text of a level. */
const word = (s) => String(s).trim().replace(/\s+/g, '_')

function cells(layer) {
  if (Array.isArray(layer.data)) return layer.data
  let bytes = Buffer.from(layer.data, 'base64')
  if (layer.compression === 'zlib') bytes = inflateSync(bytes)
  else if (layer.compression === 'gzip') bytes = gunzipSync(bytes)
  else if (layer.compression) throw Error(`layer "${layer.name}": use CSV, zlib or gzip in the map properties, not ${layer.compression}`)
  return Array.from({ length: bytes.length / 4 }, (_, i) => bytes.readUInt32LE(i * 4))
}

/** All layers in one list. A group moves the layers in it. */
const flat = (layers, x = 0, y = 0) => layers.flatMap((l) => {
  const [dx, dy] = [x + (l.offsetx ?? 0), y + (l.offsety ?? 0)]
  return l.type === 'group' ? flat(l.layers, dx, dy) : [{ ...l, dx, dy }]
})

/** `load(source)` gives a tile set that is its own file. */
export function convert(map, game, name, load) {
  if (map.orientation !== 'orthogonal' || map.infinite) throw Error('use an orthogonal map that is not infinite')
  if (map.tilewidth !== map.tileheight) throw Error('use square tiles')
  const notes = []
  const note = (text) => { if (!notes.includes(text)) notes.push(text) }
  const { width, height, tilewidth: side } = map
  const size = Number(properties(map).size ?? 1)
  const unit = size / side
  const sets = map.tilesets.map((s) => {
    if (!s.source) return s
    if (/\.tsx$/.test(s.source)) throw Error(`the tile set ${s.source} is XML: embed it in the map, or export it as .tsj`)
    return { ...load(s.source), firstgid: s.firstgid }
  }).sort((a, b) => b.firstgid - a.firstgid)
  const tile = (gid) => {
    const set = sets.find((s) => gid >= s.firstgid)
    if (!set) throw Error(`no tile set has the tile ${gid}`)
    const own = set.tiles?.find((t) => t.id === gid - set.firstgid) ?? {}
    return { name: word(kind(own) || `${set.name}_${gid - set.firstgid}`), ...properties(own) }
  }

  // A letter for each tile that the map uses.
  const layers = flat(map.layers)
  const grids = layers.filter((l) => l.type === 'tilelayer').map((l) => {
    if (l.dx || l.dy) note(`layer "${l.name}": the offset is not used`)
    const all = cells(l)
    if (all.some((g) => (g & FLAGS) !== 0)) note(`layer "${l.name}": turned and mirrored tiles show as they are in the tile set`)
    return { name: word(l.name), all: all.map((g) => (g & ~FLAGS) >>> 0) }
  })
  const used = [...new Set(grids.flatMap((g) => g.all))].filter(Boolean).sort((a, b) => a - b).map((gid) => ({ gid, ...tile(gid) }))
  const letters = new Map()
  for (const t of used) {
    if (t.letter === undefined) continue
    if ([...String(t.letter)].length !== 1 || /[\s."\\]/.test(t.letter)) throw Error(`tile "${t.name}": "${t.letter}" cannot be a letter`)
    if ([...letters.values()].includes(t.letter)) throw Error(`two tiles have the letter ${t.letter}`)
    letters.set(t.gid, t.letter)
  }
  let next = 0
  const free = () => {
    for (;;) {
      const letter = LETTERS[next] ?? String.fromCodePoint(0x100 + next - LETTERS.length)
      next++
      if (![...letters.values()].includes(letter)) return letter
    }
  }
  for (const t of used) if (!letters.has(t.gid)) letters.set(t.gid, free())

  const rows = [`size ${plain(size)}`]
  for (const t of used) {
    if (t.wall !== undefined && !['', 'solid', 'plank'].includes(t.wall)) throw Error(`tile "${t.name}": wall is solid or plank, not ${t.wall}`)
    rows.push([letters.get(t.gid), t.name, t.wall].filter(Boolean).join(' '))
  }
  for (const g of grids) {
    rows.push(`layer ${g.name}`)
    for (let y = 0; y < height; y++) rows.push(g.all.slice(y * width, (y + 1) * width).map((gid) => letters.get(gid) ?? '.').join(''))
  }

  // The place of an object is the middle of its bottom, as in the text of a level. A point has no size.
  const things = []
  for (const l of layers.filter((l) => l.type === 'objectgroup')) for (const o of l.objects) {
    const from = o.gid ? tile((o.gid & ~FLAGS) >>> 0) : {}
    const what = word(kind(o) || from.name || '')
    if (!what) throw Error(`the object ${o.id} "${o.name}" in "${l.name}" has no class`)
    if (o.polygon || o.polyline || o.ellipse || o.text) note(`object ${o.id} "${o.name}": only its box is used`)
    if (o.rotation) note(`object ${o.id} "${o.name}": its turn is not used`)
    // y goes down, and an object with a picture has its place at the bottom left.
    const low = o.gid ? o.y : o.y + o.height
    const at = `at ${plain((o.x + l.dx + o.width / 2) * unit)} ${plain((height * side - low - l.dy) * unit)}`
    const scale = o.width && !o.gid ? ` scale ${plain(o.width * unit)} ${plain(o.height * unit)}` : ''
    const values = Object.entries(properties(o)).map(([k, v]) => ` ${word(k)} ${typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'number' ? plain(v) : word(v)}`).join('')
    things.push(`${what}${o.name ? ` ${word(o.name)}` : ''} ${at}${scale}${values}`)
  }

  const id = name.toUpperCase().replace(/\W+/g, '_')
  const constant = (key, lines) => `\npub const ${key}: str = r##"\n${lines.join('\n')}\n"##\n`
  return {
    notes,
    text: `/// Made by tools/tiled from ${name}.tmj. Change the map, not this file.\nnamespace ${game}\n`
      + constant(`${id}_TILES`, rows) + (things.length ? constant(id, things) : ''),
  }
}
