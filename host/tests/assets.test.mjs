import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asks, assets } from '../../tools/lib/assets.mjs'

test('a build has the files of the games that the game needs, and its own file goes first', () => {
  const head = new Map(assets('head').map(([from, name]) => [name, from]))
  assert.equal(head.get('still.webp'), 'games/head/assets/still.webp')
  assert.equal(head.get('cuts.m4a'), 'games/slumberfell/assets/cuts.m4a')
  assert.equal(head.get('band.m4a'), 'engine/audio/band.m4a') // Slumberfell plays the band.
  // Three pieces have a `still.webp` for their page. No code names it, so it is no fault.
  assert.ok(assets('live').some(([, name]) => name === 'still.webp'))
  assert.deepEqual(assets('kite'), [])
})

test('the code can ask for a file by its name, or by a name with a part to fill in', () => {
  const code = 'let a = "wall.png"\nlet b = "$name-512.webp"\nlet c = "level ${n + 1}.m4a"'
  assert.deepEqual(['wall.png', 'skin-512.webp', 'level 3.m4a', 'skin.webp', 'wallxpng'].map((f) => asks(code, f)), [true, true, true, false, false])
})
