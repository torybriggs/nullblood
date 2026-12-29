import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readLog } from '../../tools/harness/replay.mjs'
import { script } from '../../tools/harness/script.mjs'

test('a play script takes a very small axis value, as tools/bot writes it', () => {
  const { events } = script('2 :move=-6.5e-5; 1 :move=0.5', 'desktop', 'spin')
  assert.deepEqual(events.map(e => e[1]), [':move=-6.5e-5', ':move=-6.5e-5', ':move=0.5', ':move=0.5'])
  assert.throws(() => script('1 :move=1e', 'desktop', 'spin'), /invalid input/)
})

test('a motion of the mouse comes in each tick and has no release', () => {
  const { events, ticks } = script('3 mouseX=-8+KeyA; 1 wheel=1; 1 padRX=0.5', 'desktop', 'spin')
  assert.equal(ticks, 5)
  assert.deepEqual(events, [
    [0, ':mouseX=-8', true], [0, 'KeyA', true], [1, ':mouseX=-8', true], [2, ':mouseX=-8', true], [3, ':wheel=1', true], [3, 'KeyA', false],
    [4, ':padRX=0.5', true], [5, ':padRX=0.5', false],
  ])
})

test('an old recording has no key that the engine did not know at that time', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'nullblood-')), 'log.json')
  const events = [[0, 'F2', true], [0, 'KeyA', true], [1, ':jump', true], [1, 'speed', 2], [2, 'MouseLeft', true]]
  const read = (version) => { writeFileSync(file, JSON.stringify({ version, game: 'spin', ticks: 3, events })); return readLog(file, 'spin').events.length }
  assert.deepEqual([read(1), read(2)], [3, 5])
})

test('a play script names its device, and a device of the caller wins', () => {
  const text = 'device phone; 1 tap 191,290px'
  const own = script(text, undefined, 'spin')
  assert.equal(own.device, 'phone')
  assert.deepEqual(own.events[0].slice(2, 6), [0.5, 0.5, 382, 580])
  assert.equal(script(text, 'phone-large', 'spin').device, 'phone-large')
  assert.equal(script('1 idle', undefined, 'spin').device, 'desktop')
  assert.throws(() => script('device tablet; 1 idle', undefined, 'spin'), /unknown device/)
  assert.throws(() => script('device laptop; device desktop', undefined, 'spin'), /one device line/)
})
