import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSave } from '../save.js'

const shelf = (start = {}) => {
  const all = new Map(Object.entries(start))
  return { all, storage: () => ({ getItem: (k) => all.get(k) ?? null, setItem: (k, v) => all.set(k, v) }) }
}

test('the page writes a new text at most 4 times a second, and at once at the end', () => {
  const { all, storage } = shelf()
  const save = createSave('kite', { storage })
  let news = 'best=3\n', asked = 0
  const game = { keep: () => { asked++; const text = news; news = ''; return text } }
  assert.equal(save.poll(game, 1000), true)
  assert.equal(all.get('nullblood/kite'), 'best=3\n')
  news = 'best=4\n'
  assert.equal(save.poll(game, 1100), false)
  assert.equal(asked, 1)
  assert.equal(save.flush(game), true)
  assert.equal(save.read(), 'best=4\n')
  news = 'best=5\n'
  assert.equal(save.poll(game, 1300), true) // It asks again after the end that did not come.
})

test('the quality comes from the lines and from an old JSON save, and damage gives none', () => {
  const quality = (text) => createSave('x', { storage: shelf({ 'nullblood/x': text }).storage }).quality()
  assert.equal(quality('best=9\nsettings.quality=2\n'), 2)
  assert.equal(quality('settings.quality=4\n'), 4)
  assert.equal(quality('{"settings":{"quality":3}}'), 3)
  for (const text of ['', 'best=1\n', '{"settings":', '{}', 'settings.quality=many\n', 'settings.quality=5\n', 'settings.quality=2', 'null']) assert.equal(quality(text), 0)
})

test('the device asks for less motion until the player makes a choice', () => {
  const read = (text) => createSave('x', { calm: true, storage: shelf({ 'nullblood/x': text }).storage }).read()
  assert.equal(read(''), 'settings.calm=1\n')
  assert.equal(read('best=2\n'), 'settings.calm=1\nbest=2\n')
  assert.equal(read('settings.calm=0\n'), 'settings.calm=0\n')
})

test('the first visit takes the language of the browser, as a short code', () => {
  const read = (language, text = '') => createSave('x', { language, storage: shelf({ 'nullblood/x': text }).storage }).read()
  assert.equal(read('fr'), 'settings.language=fr\n')
  assert.equal(read('zh-Hans-CN'), 'settings.language=zh-Hans\n')
  assert.equal(read('fr', 'settings.language=de\n'), 'settings.language=de\n')
  assert.equal(read(''), '')
})

test('an old JSON save of Afterglow becomes lines', () => {
  const read = (text) => createSave('x', { storage: shelf({ 'nullblood/x': text }).storage }).read()
  const record = { level: 'reef', edition: 2, time: 28.25, done: true, cells: 5, rules: 3, rows: [131073, 131080], splits: [4.5, 9] }
  assert.equal(read(JSON.stringify({ records: [record], settings: { music: 3, sound: 8, ghost: false, shake: false, paint: 1, quality: 2 } })), [
    'settings.music=5', 'settings.sound=10', 'settings.calm=1', 'settings.quality=2', 'ghost=0', 'paint=1',
    'reef.done=1', 'reef.cells=5', 'reef.edition=2', 'reef.time=28.25', 'reef.rules=3', 'reef.rows=131073,131080', 'reef.splits=4.5,9', ''].join('\n'))
  for (const text of ['{', '{}', '{"records":7}', '{"records":[null,{"level":1}],"settings":null}', '{"settings":{"music":"x"}}']) read(text)
})

test('a save that stops the game goes away only after a start without it', () => {
  const { all, storage } = shelf({ 'nullblood/x': 'bad\n' }), { storage: session } = shelf()
  const visit = () => createSave('x', { storage, session }), start = () => { const save = visit(); save.read(); return save }
  const first = visit()
  assert.equal(first.read(), 'bad\n')
  assert.equal(first.failed(true), true)
  // The second start fails too: the fault is not in the save, so the save stays.
  const second = visit()
  assert.equal(second.read(), '')
  assert.equal(second.failed(true), false)
  assert.equal(visit().read(), 'bad\n')
  // This time the start without the save works.
  start().failed(true)
  start().started()
  assert.equal(all.get('nullblood/x'), '')
  assert.equal(all.get('nullblood/x.refused'), 'bad\n')
  assert.equal(start().failed(true), false) // With no save, there is nothing to try.
})

test('a newer save of another page does not go away with the one that failed', () => {
  const { all, storage } = shelf({ 'nullblood/x': 'bad\n' }), { storage: session } = shelf()
  const start = () => { const save = createSave('x', { storage, session }); return { save, text: save.read() } }
  start().save.failed(true)
  all.set('nullblood/x', 'best=9\n') // Before the start without the save.
  const second = start()
  assert.equal(second.text, 'best=9\n')
  second.save.started()
  assert.equal(all.get('nullblood/x'), 'best=9\n')

  all.set('nullblood/x', 'bad\n')
  const third = start()
  assert.equal(third.text, '')
  all.set('nullblood/x', 'best=10\n') // During that start.
  third.save.started()
  assert.equal(all.get('nullblood/x'), 'best=10\n')

  all.set('nullblood/x', 'worse\n')
  const fourth = start()
  all.set('nullblood/x', 'best=11\n') // Before the failure: the text that failed is the one of the start.
  assert.equal(fourth.save.failed(true), true)
  assert.equal(start().text, 'best=11\n')
})

test('a fault that is not in the game never costs the save', () => {
  const { all, storage } = shelf({ 'nullblood/x': 'best=9\n' }), { storage: session } = shelf()
  const visit = () => { const save = createSave('x', { storage, session }); save.read(); return save }
  assert.equal(visit().failed(false), false)
  visit().started()
  assert.equal(all.get('nullblood/x'), 'best=9\n')
  // The game stopped with the save, and then the GPU stopped the start without it: the next start has the save again.
  assert.equal(visit().failed(true), true)
  assert.equal(visit().failed(false), false)
  assert.equal(visit().read(), 'best=9\n')
  visit().started()
  assert.equal(all.get('nullblood/x'), 'best=9\n')
})

test('a text that the device refuses waits, and one that is written after a hidden page still counts', () => {
  const all = new Map()
  let full = true
  const save = createSave('x', { storage: () => ({ getItem: (k) => all.get(k) ?? null, setItem: (k, v) => { if (full) throw Error('full'); all.set(k, v) } }) })
  let news = 'best=3\n'
  const game = { keep: () => { const text = news; news = ''; return text } }
  assert.equal(save.poll(game, 1000), false)
  full = false
  assert.equal(save.flush(game), true)
  assert.equal(all.get('nullblood/x'), 'best=3\n')
  assert.equal(save.poll(game, 1001), true) // The page looks at the quality only after `poll`.
  assert.equal(save.poll(game, 1002), false)
})

test('after a refused write the page asks for the text seldom, and says one time that the device is full', () => {
  const { all, storage } = shelf(), told = []
  const small = () => ({ ...storage(), setItem: (k, v) => { if (v.length > 10) throw Error('full'); all.set(k, v) } })
  const save = createSave('x', { storage: small, onFull: (letters) => told.push(letters) })
  let asked = 0, text = 'a=1\n'
  const game = { keep: () => { asked++; return text } }
  assert.equal(save.poll(game, 0), true)
  text = 'a=1111111111\n'
  for (let now = 250; now < 10250; now += 16) save.poll(game, now)
  assert.equal(asked, 3)
  assert.deepEqual(told, [13])
  assert.equal(all.get('nullblood/x'), 'a=1\n') // The last save that fits stays.
  text = 'a=2\n'
  assert.equal(save.poll(game, 11000), true)
  assert.equal(all.get('nullblood/x'), 'a=2\n')
  text = 'a=1111111111\n'
  save.poll(game, 12000)
  assert.equal(told.length, 2)
})

test('a page does not write over the newer save of another page', () => {
  const { all, storage } = shelf({ 'nullblood/x': 'best=50\n' })
  const save = createSave('x', { storage })
  assert.equal(save.changed({ key: 'nullblood/y' }), false)
  assert.equal(save.changed({ key: 'nullblood/x' }), true)
  assert.equal(save.flush({ keep: () => 'best=11\n' }), false)
  assert.equal(all.get('nullblood/x'), 'best=50\n')
})

test('a private window has no storage, and nothing fails', () => {
  const save = createSave('x', { storage: () => { throw Error('denied') } })
  assert.equal(save.flush({ keep: () => 'best=1\n' }), false)
  assert.equal(save.read(), '')
  assert.equal(save.failed(true), false)
})

test('the player hears that there is no room also when no save ever worked', () => {
  const told = [], full = { getItem: () => null, setItem() { throw Error('full') } }
  const save = createSave('x', { storage: () => full, onFull: (n) => told.push(n) })
  save.flush({ keep: () => 'best=1\n' })
  save.flush({ keep: () => 'best=2\n' })
  assert.deepEqual(told, [7])
})
