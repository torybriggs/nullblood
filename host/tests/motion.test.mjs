// The numbers of tools/motion: each fault that a strip must name, in a figure of a few sticks.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { choose, joins, landing, numbers, period, toView } from '../../tools/lib/strip.mjs'

/** A figure that goes along `way` (radians). `leg(t)` gives the hip, the knee, the ankle and the place of the body along the way. */
/** `over`: the figure stands on its head, as in the middle of a roll. */
const film = (ticks, leg, way = 0, over = false) => {
  const out = p => [p[0] * Math.cos(way), p[1], p[0] * Math.sin(way)]
  const right = p => [p[0] - 0.2 * Math.sin(way), p[1], p[2] + 0.2 * Math.cos(way)]
  const turned = p => over ? [p[0], 1.8 - p[1]] : p
  return {
    name: 'test.leg', cycle: true, marks: [], frames: Array.from({ length: ticks }, (_, t) => {
      const { hip, knee, ankle, at } = leg(t), go = p => out(turned([(over ? -p[0] : p[0]) + at, p[1]]))
      return {
        at: out([at, 0]), front: out([1, 0]), sheets: {}, feet: { 'foot.l': [go([ankle[0] - 0.05, ankle[1] - 0.1]), go([ankle[0] + 0.15, ankle[1] - 0.1])] },
        bones: { hips: [go(hip), go([hip[0], hip[1] + 0.2]), 0.1, 0.1], 'thigh.l': [go(hip), go(knee), 0.1, 0.1], 'thigh.r': [right(go(hip)), right(go(knee)), 0.1, 0.1], 'shin.l': [go(knee), go(ankle), 0.1, 0.1] },
      }
    }),
  }
}
const stand = { hip: [0, 0.9], knee: [0.05, 0.5], ankle: [0, 0.1] }

test('a foot that stands while the body goes on has no slip, and a foot that goes with the body slides', () => {
  const goes = 0.02
  for (const way of [0, 1.1, -2.4]) {
    const good = numbers(toView(film(20, t => ({ ...stand, ankle: [-goes * t, 0.1], at: goes * t }), way)))
    assert.equal(good.slips.length, 1)
    assert.ok(good.slips[0].cm < 0.01)
    assert.ok(Math.abs(good.speed - goes * 60) < 1e-6)
    const bad = numbers(toView(film(20, t => ({ ...stand, at: goes * t }), way)))
    assert.ok(Math.abs(bad.slips[0].cm - goes * 17 * 100) < 0.01)
    assert.equal(numbers(toView(film(20, t => ({ ...stand, ankle: [0, 0.2], at: goes * t }), way))).slips.length, 0)
  }
})

test('a knee to the back and a straight knee have a name, in each direction of the figure', () => {
  for (const way of [0, 2, -1]) for (const over of [false, true]) {
    const knee = x => numbers(toView(film(10, () => ({ ...stand, knee: [x, 0.5], at: 0 }), way, over))).knees.find(k => k.name === 'knee.l')
    assert.deepEqual([knee(0.05).back, knee(0.05).straight], [0, 0])
    assert.deepEqual([knee(-0.05).back, knee(-0.05).straight], [10, 0])
    assert.deepEqual([knee(0).back, knee(0).straight], [0, 10])
  }
})

test('a joint that is in another place for one tick is the largest jump', () => {
  const jump = numbers(toView(film(20, t => ({ ...stand, ankle: [t < 12 ? 0 : 0.3, 0.1], at: 0 })))).jumps[0]
  assert.equal(jump.name, 'shin.l')
  assert.ok(Math.abs(jump.cm - 30) < 0.01)
})

test('a change between two motions names the part that jumps near it, and the wait after the button', () => {
  const f = at => { const g = toView(film(40, t => ({ ...stand, ankle: [t < at ? 0 : 0.3, 0.1], at: 0 }))); g.marks = [[10, 'press'], [12, 'to strike']]; return joins(g) }
  assert.deepEqual(f(13).map(j => [j.act, j.at, j.wait, j.parts.map(p => p.name)]), [['strike', 12, 2, ['shin.l']]])
  assert.deepEqual(f(30)[0].parts, [])
})

test('the length of a cycle comes from the pose, and it starts at the landing', () => {
  for (const round of [17, 31, 46.5]) {
    const f = toView(film(130, t => { const a = t / round * 2 * Math.PI; return { ...stand, ankle: [0.3 * Math.cos(a), 0.1 + Math.max(0, 0.2 * Math.sin(a))], at: 0.05 * t } }))
    const found = period(f.frames)
    assert.ok(Math.abs(found - round) < 0.2, `${found} for ${round}`)
    const t = landing(f.frames, Math.round(round))
    assert.ok(t > 0 && t <= round + 1 && f.frames[t].feet['foot.l'][0][1] < 0.02 && f.frames[t - 1].feet['foot.l'][0][1] >= 0.02)
  }
})

test('the pictures are in order, inside the motion, and more of them are near a hit', () => {
  for (const n of [2, 5, 14, 20]) for (const ticks of [20, 36, 90]) for (const hit of [undefined, 0, 9, ticks - 1]) {
    const at = choose(n, ticks, hit, false)
    assert.ok(at.length <= n && at.every((t, i) => t >= 0 && t < ticks && (i === 0 || t > at[i - 1])), `${n} of ${ticks}, hit ${hit}: ${at}`)
    if (hit !== undefined) assert.ok(at.includes(hit))
  }
  assert.ok(choose(14, 60, 20, false).filter(t => Math.abs(t - 20) <= 4).length >= 6)
})

test('a body with no foot on the floor has no slip, and the numbers say how often', () => {
  const float = (high) => numbers(toView(film(20, t => ({ ...stand, ankle: [0, high], at: 0.02 * t })))).floor
  assert.equal(float(0.1).off, 0)
  assert.deepEqual([float(0.15).off, float(0.15).of], [20, 20])
  assert.ok(Math.abs(float(0.15).cm - 5) < 1e-6)
})
