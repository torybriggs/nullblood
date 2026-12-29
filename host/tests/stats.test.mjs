import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describe, wantsStats } from '../stats.js'

test('the query turns the display on and off, and the site keeps the choice', () => {
  const store = {}
  assert.equal(wantsStats('', store), false)
  assert.equal(wantsStats('?stats', store), true)
  assert.equal(wantsStats('', store), true)
  assert.equal(wantsStats('?stats=0', store), false)
  assert.equal(wantsStats('', store), false)
})

test('with no storage, the query still works', () => {
  assert.equal(wantsStats('?stats', undefined), true)
  assert.equal(wantsStats('', undefined), false)
})

test('a slow second is late, and it shows its worst frame', () => {
  const slow = Array.from({ length: 40 }, (_, i) => [i * 25, i === 7 ? 33.4 : 25, 1.2])
  const s = describe(slow, [14, 16], [1189, 671], [1902, 1074])
  assert.equal(s.fps, 40)
  assert.equal(s.late, true)
  assert.match(s.text, /worst 33\.4 ms/)
  assert.match(s.text, /gpu 15\.0 {2}cpu 1\.2 ms/)
  assert.match(s.text, /3D 1189x671 \(63%\)\nscreen 1902x1074/)
  assert.equal(describe(slow.map((f) => [f[0], 16.67, 1]), [], [0, 0], [1902, 1074]).late, false)
  assert.doesNotMatch(describe(slow, [], [0, 0], [1902, 1074]).text, /gpu|3D/)
})
