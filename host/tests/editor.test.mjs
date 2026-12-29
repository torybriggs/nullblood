// The parts of the level editor that need no browser: its text and its space.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLevel, readKinds, readRow, value, word, writeRow } from '../editor/text.js'
import { alongLine, boxOf, columns, createCamera, degrees, hitBox, hitLand, inside, boxAround, floor } from '../editor/space.js'

const field = (name, sort, more) => ({ name, sort, start: 0, lo: 0, hi: 1, words: '', note: '', ...more })
const made = (flat, ground) => readKinds({
  flat, levels: [],
  list: [
    { name: 'sun', one: true, first: 0, count: 1 }, { name: 'wall', width: 2, height: 2, depth: 0.5, first: 1, count: 0 },
    { name: 'plate', width: 1, height: 1, depth: 1, first: 1, count: 1 }, { name: 'gate', width: 2, height: 2, depth: 1, first: 2, count: 3 },
  ],
  fields: [field('high', 'Number', { start: 48, hi: 90 }), field('opens', 'Link'), field('wood', 'Choice', { words: 'pine oak' }), field('paint', 'Color', { start: 0x808080 }), field('line', 'Path')],
}, ground).kinds
const kinds = made(false)
const YARD = `
// The light
sun      high 34

// The yard
wall     at 1 0   2  turn 90 // by hand
gate  g1    at 0 0 -5   paint #ffc24a wood oak
plate       at 4 0 4  opens g1
`

test('a change writes only its own line', () => {
  const level = createLevel(YARD, kinds)
  assert.equal(level.text(), YARD)
  const [wall, gate, plate] = level.things()
  level.begin()
  level.set(wall.id, { at: [1.5, 0, 2] })
  assert.deepEqual(level.text().split('\n').filter((l, i) => l !== YARD.split('\n')[i]), ['wall     at 1.5 0 2   turn 90   // by hand'])
  level.set(gate.id, { name: 'great' })
  assert.match(level.text(), /plate .* opens great/)
  level.begin()
  level.remove([gate.id])
  assert.doesNotMatch(level.text(), /opens/)
  level.undo(); level.undo()
  assert.equal(level.text(), YARD)
  level.redo()
  assert.match(level.text(), /opens great/)
  assert.equal(level.get(plate.id).values.opens, 'great')
})

test('a set of the same value keeps the form of the line, and no empty step stays', () => {
  const level = createLevel(YARD, kinds)
  level.begin()
  level.set(level.things()[0].id, { at: [1, 0, 2] })
  level.end()
  assert.equal(level.text(), YARD)
  assert.equal(level.canUndo(), false)
})

test('copies get free names, and their links stay together', () => {
  const level = createLevel(YARD, kinds)
  const [, gate, plate] = level.things()
  const [a, b] = level.copy([gate.id, plate.id])
  assert.equal(level.get(a).name, 'g2')
  assert.equal(level.get(b).values.opens, 'g2')
})

test('settings go to their line, and a new one goes to the others', () => {
  const level = createLevel(YARD, kinds)
  level.setOne('sun', { high: '20' })
  assert.match(level.text(), /^sun +high 20$/m)
  const empty = createLevel('\nwall at 0 0 0\n', kinds)
  empty.setOne('sun', { high: '20' })
  assert.equal(empty.text(), '\nsun      high 20\nwall at 0 0 0\n')
})

test('a new text keeps the ids of equal lines', () => {
  const level = createLevel(YARD, kinds)
  const id = level.things()[2].id
  level.replace(YARD.replace('at 1 0', 'at 7 0'))
  assert.equal(level.things()[2].id, id)
  level.undo()
  assert.equal(level.text(), YARD)
})

test('2D lines, the land, paths and words', () => {
  const flat = made(true)
  const line = 'gate             at 2 -1.5   turn 90   scale 2 3   line 0,0 4,0 4.5,-2'
  const t = readRow(line, flat)
  assert.deepEqual([t.at, t.turn, t.scale], [[2, -1.5, 0], [0, 0, 90], [2, 3, 1]])
  assert.equal(writeRow(t, flat), line)
  const path = flat.get('gate').fields[2]
  assert.deepEqual(value(t, path), [[0, 0], [4, 0], [4.5, -2]])
  assert.equal(word(path, [[0, 0], [1.23456, -0.0001]]), '0,0 1.235,0')
  const hills = made(false, (x, z) => x + z)
  const level = createLevel('wall at 3 4\nwall at 3 1 4', hills)
  const [low, free] = level.things()
  assert.deepEqual([low.at, low.land, free.land], [[3, 7, 4], true, false])
  level.set(low.id, { at: [5, 0, 5] })
  assert.deepEqual(level.get(low.id).at, [5, 10, 5])
  assert.match(level.text(), /^wall +at 5 5$/m)
  level.set(low.id, { at: [5, 12, 5], land: false })
  assert.match(level.text(), /^wall +at 5 12 5$/m)
})

test('degrees and columns agree', () => {
  for (const d of [[0, 90, 0], [30, -45, 10], [-80, 170, 60], [90, 20, 0]]) degrees(columns(d)).forEach((x, i) => assert.ok(Math.abs(x - d[i]) < 0.01, `${d} gives ${degrees(columns(d))}`))
})

test('the camera finds the pixel of a point and the point of a pixel', () => {
  for (const flat of [false, true]) {
    const c = createCamera(flat)
    Object.assign(c, { width: 800, height: 600, target: [2, 1, 0] })
    c.orbit(120, 30)
    const [x, y, depth] = c.project([3, 2, 0])
    const way = c.ray(x, y), at = c.eye().map((e, i) => e + way[i] * alongLine([3, 2, 0], way.map((_, k) => (k === i ? 0 : 0)), c.eye(), way))
    assert.ok(depth > 1)
    assert.ok(Math.hypot(at[0] - 3, at[1] - 2, at[2]) < 0.001)
    const before = c.project([3, 2, 0])
    c.zoom(0.5, before[0], before[1])
    if (flat) assert.ok(Math.hypot(c.project([3, 2, 0])[0] - before[0], c.project([3, 2, 0])[1] - before[1]) < 0.01)
  }
})

test('a ray finds a box, the land and an outline', () => {
  const box = boxOf(readRow('wall at 0 0 0 turn 90', kinds), kinds.get('wall'))
  const hit = hitBox([5, 1, 0], [-1, 0, 0], box)
  assert.ok(Math.abs(hit.point[0] - 0.25) < 1e-6 && hit.normal[0] > 0.99)
  const land = hitLand([0, 50, 0], [0.6, -0.8, 0], (list) => list.map(([x]) => x * 0.1))
  assert.ok(Math.abs(land[1] - land[0] * 0.1) < 0.02, `${land}`)
  assert.equal(hitLand([0, 50, 0], [0, 1, 0], (list) => list.map(() => 0)), null)
  assert.ok(inside([3, 1], [[0, 0], [4, 0], [4, 4]]) && !inside([1, 3], [[0, 0], [4, 0], [4, 4]]))
})

test('in 2D a thing stands on the highest edge below it, and an outline has the box of its corners', () => {
  const rock = [[0, 0, 0], [10, 0, 0], [10, 4, 0], [0, 2, 0]]
  assert.equal(floor([rock], [5, 9]), 3)
  assert.equal(floor([rock], [5, 1]), 0)
  assert.equal(floor([rock], [11, 9]), null)
  const { middle, half } = boxAround(rock)
  assert.deepEqual([middle, half], [[5, 2, 0], [5, 2, 0]])
})

test('an empty step keeps redo, and a cancelled step leaves no trace', () => {
  const level = createLevel('wall at 0 0 0', kinds)
  const [{ id }] = level.things()
  const move = (x) => { level.begin(); level.set(id, { at: [x, 0, 0] }); level.end() }
  move(1); level.undo()
  level.begin(); level.end()
  assert.ok(level.canRedo())
  level.begin(); level.set(id, { at: [5, 0, 0] }); level.cancel()
  assert.equal(level.text(), 'wall at 0 0 0')
  level.redo()
  assert.deepEqual(level.get(id).at, [1, 0, 0])
})

test('the last place of a line counts, and a very large number in a name is only text', () => {
  assert.deepEqual([readRow('wall at 1 2 at 3 4 5', kinds)].map((t) => [t.at, t.land]), [[[3, 4, 5], false]])
  assert.equal(createLevel('wall c9007199254740992 at 0 0 0', kinds).freeName('c9007199254740992'), 'c9007199254740993')
})
