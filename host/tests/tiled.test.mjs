import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { convert } from '../../tools/lib/tiled.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const bytes = (cells) => Buffer.from(new Uint32Array(cells).buffer).toString('base64')
const map = (more) => ({
  orientation: 'orthogonal', width: 3, height: 2, tilewidth: 8, tileheight: 8,
  tilesets: [
    { firstgid: 1, name: 'a', tiles: [{ id: 0, type: 'stone', properties: [{ name: 'wall', value: 'solid' }] }] },
    { firstgid: 5, source: 'b.tsj' },
  ],
  layers: [{ type: 'tilelayer', name: 'my walls', data: [0, 5, 0, 1, 1, 0x80000001] }], ...more,
})
const load = () => ({ name: 'b', tiles: [{ id: 0, class: 'coin', properties: [{ name: 'letter', value: 'o' }] }] })

test('the level file of each game is the same as its map', () => {
  for (const game of readdirSync(join(root, 'games'))) {
    const dir = join(root, 'games', game, 'levels')
    for (const file of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.tmj')) : []) {
      const name = file.slice(0, -4)
      const { text } = convert(json(join(dir, file)), game, name, (source) => json(join(dir, source)))
      assert.equal(readFileSync(join(dir, `${name}.blood`), 'utf8'), text, `run tools/tiled ${game}`)
    }
  }
})

test('tiles get their letters, and row 1 is the top', () => {
  const { text, notes } = convert(map(), 'g', 'one', load)
  assert.match(text, /size 1\n# stone solid\no coin\nlayer my_walls\n\.o\.\n###\n/)
  assert.equal(notes.length, 1)
  const packed = map({ layers: [{ type: 'tilelayer', name: 'my walls', encoding: 'base64', compression: '', data: bytes([0, 5, 0, 1, 1, 1]) }] })
  assert.equal(convert(packed, 'g', 'one', load).text, text)
})

test('an object is a line of a level, with y up and its place at the middle of its bottom', () => {
  const objects = [
    { id: 1, name: 'north gate', type: 'gate', x: 8, y: 0, width: 8, height: 16, properties: [{ name: 'open', value: false }, { name: 'need', value: 3 }] },
    { id: 2, name: '', gid: 5, x: 16, y: 8, width: 8, height: 8 },
    { id: 3, name: '', class: 'start', point: true, x: 4, y: 16, width: 0, height: 0 },
  ]
  const { text } = convert(map({ layers: [{ type: 'group', layers: [{ type: 'objectgroup', name: 'things', objects }] }] }), 'g', 'one', load)
  assert.match(text, /\ngate north_gate at 1\.5 0 scale 1 2 open off need 3\ncoin at 2\.5 1\nstart at 0\.5 0\n/)
})

test('a map that cannot work says why', () => {
  assert.throws(() => convert(map({ infinite: true }), 'g', 'one', load), /infinite/)
  assert.throws(() => convert(map({ tilesets: [{ firstgid: 1, source: 'x.tsx' }] }), 'g', 'one', load), /embed/)
  assert.throws(() => convert(map({ layers: [{ type: 'objectgroup', name: 'q', objects: [{ id: 4, name: 'n', x: 0, y: 0, width: 0, height: 0 }] }] }), 'g', 'one', load), /object 4/)
})
