import assert from 'node:assert/strict'
import { test } from 'node:test'
import { debugText } from '../debug.js'

const store = (start = {}) => { const all = { ...start }; return { all, getItem: (k) => all[k] ?? null, setItem: (k, v) => { all[k] = v }, removeItem: (k) => { delete all[k] } } }
const open = (search, kept = store(), once = store()) => debugText(search, 'slumberfell', () => kept, () => once)

test('debug is off until the link asks for it, and then the device keeps it', () => {
  const kept = store()
  assert.equal(open('', kept).text, '')
  assert.equal(open('?debug', kept).text, 'on=1')
  open('', kept).save('on=1;bloom=2')
  assert.equal(open('', kept).text, 'on=1;bloom=2')
  assert.equal(open('?debug=0', kept).text, '')
  assert.equal(open('', kept).text, '')
})

test('a page that a tool drives never reads the values of a person', () => {
  const kept = store({ 'nullblood.debug': '1', 'nullblood/slumberfell.debug': 'on=1;bloom=2' })
  for (const way of ['paused', 'seed=3', 'record', 'rewind=1', 'live', 'duel=1', 'edit']) {
    assert.equal(open(`?${way}`, kept).text, '')
    assert.equal(open(`?${way}&debug`, kept).text, 'on=1')
    assert.equal(open(`?${way}&debug=bloom=3`, kept).text, 'bloom=3')
  }
  assert.equal(open('?debug=bloom=3', kept).keeps, false)
  assert.equal(kept.all['nullblood/slumberfell.debug'], 'on=1;bloom=2')
})

test('the place of the player counts for one load', () => {
  const kept = store({ 'nullblood.debug': '1' }), once = store()
  open('', kept, once).carry('on=1;level=3;@x=4')
  assert.equal(open('', kept, once).text, 'on=1;level=3;@x=4')
  assert.equal(open('', kept, once).text, 'on=1')
})

test('a link gives values, and never a place', () => {
  const kept = store(), once = store()
  assert.equal(open('?debug=bloom=2;@x=4;@dirty=0', kept, once).text, 'bloom=2')
  open('?debug=bloom=2', kept, once).carry('on=1;level=3;@x=4')
  assert.equal(open('?debug=on=1;level=3', kept, once).text, 'on=1;level=3;@x=4')
  assert.equal(open('?debug=on=1;level=3', kept, once).text, 'on=1;level=3')
  open('?debug=bloom=2', kept, once).carry('on=1;level=3;@x=4')
  assert.equal(open('?debug=bloom=9', kept, once).text, 'bloom=9')
})

test('a page with no storage still opens', () => {
  const no = () => { throw Error('refused') }
  assert.equal(debugText('', 'slumberfell', no, no).text, '')
})
