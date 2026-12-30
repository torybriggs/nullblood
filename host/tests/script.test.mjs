import { acts } from '../../native/lib.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { plan, readLog } from '../../tools/harness/replay.mjs'
import { advance, segments } from '../../tools/harness/run.mjs'
import { script, tunes } from '../../tools/harness/script.mjs'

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

test('a gesture is a finger, or the mouse if it says so, and a recording can have both', () => {
  const { events } = script('1 tap .5,.8; 2 drag .1,.2 .3,.2 mouse+hold .9,.9', 'desktop', 'spin')
  assert.deepEqual(events.map((e) => [e[1], ...e.slice(6)]), [[1, true], [1, false], [1, true, true], [2, true], [1, true, true], [1, false, true], [2, false]])
  for (const text of ['1 tap mouse', '2 drag .1,.2 mouse', '1 tap .5,.8 pen']) assert.throws(() => script(text, 'desktop', 'spin'), /bad gesture/)
  const file = join(mkdtempSync(join(tmpdir(), 'nullblood-')), 'log.json')
  const read = (list) => { writeFileSync(file, JSON.stringify({ version: 2, game: 'spin', ticks: 3, events: list })); return readLog(file, 'spin').events }
  assert.deepEqual(read(events), events)
  assert.throws(() => read([[0, 1, 0.5, 0.5, 9, 9, true, 'mouse']]), /bad event/)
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

test('--tune sets knobs before the first tick, also for a picture at tick 0, and a recording keeps its own', () => {
  assert.deepEqual(tunes('exposure=0.8,level=2,turn=-1e-2'), [[0, 'exposure', 0.8], [0, 'level', 2], [0, 'turn', -0.01]])
  assert.deepEqual(tunes(''), [])
  assert.deepEqual(tunes('a=8E-1,b=1e+0').map((e) => e[2]), [0.8, 1])
  for (const text of ['level', 'level=', 'level=x', '=2']) assert.throws(() => tunes(text), /invalid knob/)
  assert.deepEqual(plan('spin', { script: '2 KeyA', tune: 'speed=2' }).events.slice(0, 2), [[0, 'speed', 2], [0, 'KeyA', true]])
  assert.deepEqual(plan('spin', { shots: '0', tune: 'speed=2' }).events, [[0, 'speed', 2]])
  // The states at tick 0 have the knobs, with and without a stop there.
  const { events } = plan('spin', { script: '2 KeyA', tune: 'speed=2' })
  for (const stops of [[0, 2], [2]]) {
    const heard = [], sim = { step: (n, list = []) => { heard.push(...list); sim.tick += n }, snapshot: () => ({ tick: sim.tick, heard: heard.length }), hash: () => '', tick: 0 }
    const samples = [...segments(events, stops, true)].flatMap((part) => advance(part, sim).samples)
    assert.deepEqual(samples, [{ tick: 0, heard: 1 }, { tick: 1, heard: 2 }, { tick: 2, heard: 2 }])
  }
  assert.throws(() => plan('spin', { replay: 'log.json', tune: 'speed=2' }), /a recording has its own knobs/)
})

test('--size is the page of the touches and of the run, and a recording keeps it', () => {
  const { info, events } = plan('spin', { script: '1 tap 250,100px', size: '500x400' })
  assert.deepEqual(info.size, [500, 400])
  assert.deepEqual(events[0].slice(2, 6), [0.5, 0.25, 500, 400])
  assert.equal('size' in plan('spin', { script: '1 idle' }).info, false)
  for (const size of ['500', '0x4', '5x5x5', 'a']) assert.throws(() => plan('spin', { script: '1 idle', size }))
  const file = join(mkdtempSync(join(tmpdir(), 'nullblood-')), 'log.json')
  writeFileSync(file, JSON.stringify({ version: 2, ...info, ticks: 1, events }))
  assert.deepEqual(plan('spin', { replay: file }).info.size, [500, 400])
})

test('a replay has the start and each turn of its recording, and --size, --device or --scale give another screen', () => {
  const tall = [764, 1160, 2, 59, 0, 34, 0], wide = [1188, 736, 2, 0, 59, 21, 59]
  const file = join(mkdtempSync(join(tmpdir(), 'nullblood-')), 'log.json')
  const events = [[3, 'KeyA', true], [5, 'screen', wide]]
  writeFileSync(file, JSON.stringify({ version: 2, game: 'spin', seed: 4, quality: 1, scale: 2, ticks: 9, start: { screen: tall, saved: 'best=7', debug: 'on' }, events }))
  const own = plan('spin', { replay: file })
  assert.deepEqual([own.info.start, own.info.size, own.events], [{ screen: tall, saved: 'best=7', debug: 'on' }, [382, 580], events])
  const large = plan('spin', { replay: file, scale: '3' })
  assert.deepEqual([large.info.start.screen, large.events[1][2]], [[1146, 1740, 3, 59, 0, 34, 0], [1782, 1104, 3, 0, 59, 21, 59]])
  const other = plan('spin', { replay: file, size: '500x400' })
  assert.deepEqual([other.info.start.screen, other.events], [[1000, 800, 2, 0, 0, 0, 0], [events[0]]])
  // A copy of a replay keeps the size, and --device is still another screen.
  writeFileSync(file, JSON.stringify({ version: 2, ...own.info, ticks: 9, events: own.events }))
  assert.deepEqual(plan('spin', { replay: file, device: 'phone' }).info.start.screen.slice(0, 3), [764, 1160, 2])
  // An old recording has no start: --device gives it, and the turn stays.
  writeFileSync(file, JSON.stringify({ version: 2, game: 'spin', seed: 4, quality: 1, scale: 2, ticks: 9, events }))
  const old = plan('spin', { replay: file, device: 'phone' })
  assert.deepEqual([old.info.start.screen.slice(0, 3), old.events], [[764, 1160, 2], events])
  assert.deepEqual(plan('spin', { script: '1 idle', size: '501x401', scale: '1.5' }).info.start.screen, [752, 602, 1.5, 0, 0, 0, 0])
})

test('the desktop host gets the input of the last tick before its picture', () => {
  const start = { screen: [100, 100, 1, 0, 0, 0, 0] }, turn = ['screen', [200, 100, 1, 0, 0, 0, 0]]
  const names = acts({ seed: 1, quality: 1, ticks: 2, start }, [[1, 'KeyA', true], [2, ...turn]], [1, 2]).slice(3)
  assert.deepEqual(names, [['step', 1], ['snap'], ['event', ['KeyA', true]], ['step', 1], ['event', turn], ['step', 0], ['snap'], ['draw', 0], ['snap']])
})

test('--shots takes a part of a long run', () => {
  assert.deepEqual(plan('spin', { script: '20 idle', shots: '3,10-16:3' }).shots, [3, 10, 13, 16])
  assert.deepEqual(plan('spin', { script: '20 idle', shots: '4-6' }).shots, [4, 5, 6])
  for (const shots of ['6-4', '4-6:0', '4-']) assert.throws(() => plan('spin', { script: '20 idle', shots }))
})
