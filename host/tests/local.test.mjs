// The level that the browser keeps for a public copy: host/editor/local.js.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLocal, textOf } from '../editor/local.js'

const kinds = new Map([['sun', {}], ['tree', {}]]), YARD = '\nsun high 3\ntree at 0 0 0\n', KEY = 'nullblood/lab.level.yard'
const open = (all = new Map(), refuses = false) => {
  const storage = () => { if (refuses) throw Error('no'); return { getItem: (k) => all.get(k) ?? null, setItem: (k, v) => all.set(k, v), removeItem: (k) => all.delete(k) } }
  let text, busy = false
  const ed = { name: 'lab', kinds, busy: () => busy, touch() {}, level: { text: () => text, replace: (next) => { text = next } } }
  const file = createLocal(ed, { name: 'yard', text: YARD }, storage)
  text = file.text
  return { all, file, ed, set: (next) => { text = next }, hold: (on) => { busy = on } }
}

test('a level stays for the next visit, and the level of the game needs no place', () => {
  const one = open()
  one.file.store(YARD)
  assert.equal(one.all.size, 0)
  one.set(`${YARD}tree at 1 0 0\n`)
  assert.equal(one.file.isNew(), true)
  one.file.store(one.ed.level.text())
  assert.equal(one.file.isNew(), false)
  const next = open(one.all)
  assert.equal(next.file.text, `${YARD}tree at 1 0 0\n`)
  next.file.reset()
  next.file.store(next.ed.level.text())
  assert.equal(next.all.size, 0)
})

test('a browser that keeps nothing says so one time', () => {
  const { file, set } = open(new Map(), true)
  set(`${YARD}tree\n`)
  file.store(`${YARD}tree\n`)
  assert.match(file.note, /won’t save/)
  assert.equal(file.isNew(), true)
  file.note = ''
  file.store(`${YARD}tree\n`)
  assert.equal(file.note, '')
})

test('a level that the next visit cannot read counts as not kept', () => {
  const { all, file } = open()
  const long = `${YARD}// ${'x'.repeat(600_000)}`
  file.store(long)
  assert.equal(all.size, 0)
  assert.match(file.note, /won’t save/)
})

test('a level that stops the game goes away, also from a full storage', () => {
  const all = new Map([[KEY, 'tree at 9 9 9']])
  all.set = () => { throw Error('full') }
  assert.equal(open(all).file.drop(), true)
  assert.equal(all.has(KEY), false)
})

test('a level that stops the game goes beside', () => {
  const { all, file } = open(new Map([[KEY, 'tree at 9 9 9']]))
  assert.equal(file.drop(), true)
  assert.deepEqual([...all], [[`${KEY}.refused`, 'tree at 9 9 9']])
  assert.equal(file.drop(), false)
})

test('the change of another page comes in, but not during a move', () => {
  const { all, file, ed, hold } = open()
  all.set(KEY, 'tree at 5 0 0')
  hold(true); file.check()
  assert.equal(ed.level.text(), YARD)
  hold(false); file.check()
  assert.equal(ed.level.text(), 'tree at 5 0 0')
  assert.equal(file.isNew(), false)
})

test('the text of a file', () => {
  assert.equal(textOf(`namespace lab\n\n/// A "note".\npub const YARD: str = r"${YARD}"\n`, kinds), YARD)
  assert.equal(textOf(YARD.replaceAll('\n', '\r\n'), kinds), YARD)
  for (const bad of ['', 'hello', 'tree "at"', 'tree \0', `tree\n${' '.repeat(600_000)}`]) assert.equal(textOf(bad, kinds), undefined)
})
