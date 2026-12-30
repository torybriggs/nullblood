import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const heard = {}
globalThis.addEventListener = (type, f) => { heard[type] ??= f }
globalThis.innerWidth = 200
globalThis.innerHeight = 100
const log = []
const ring = { style: {}, hidden: true }
const back = { click: () => log.push('gallery') }
globalThis.document = { hidden: false, addEventListener: (type, f) => { heard[type] = f }, querySelector: (what) => what === '.back' ? back : what === '#tap' ? ring : {}, querySelectorAll: () => [], body: { dataset: {} } }
globalThis.location = { set href(to) { log.push(to) } }
globalThis.fetch = async (url) => { log.push(`look ${url}`); if (url === '../lost/') throw Error('no network'); return { ok: url === '../heartstitch/' } }
const { bindMute, countHidden, firstTap, followMenu, leave, pictureCounts, ready } = await import('../page.js')

test('a game opens another game of the site, and all that is not there is the gallery', async () => {
  const went = async (next) => { log.length = 0; await leave(next); return log.join(', ') }
  assert.equal(await went('heartstitch'), 'look ../heartstitch/, ../heartstitch/')
  assert.equal(await went('nothing'), 'look ../nothing/, gallery')
  assert.equal(await went('lost'), 'look ../lost/, gallery')
  for (const name of ['', '..', '//evil.example', 'https://evil.example', 'a/b', 'Heartstitch', '%2e%2e']) assert.equal(await went(name), 'gallery')
})

test('the page goes one time, also when the game asks in each frame', async () => {
  log.length = 0
  for (let i = 0; i < 3; i++) followMenu({ menu: false, open: false, leaves: true, next: 'heartstitch' })
  await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(log, ['look ../heartstitch/', '../heartstitch/'])
})

test('the first tap of the wait counts and shows a ring, but not a tap on a button', () => {
  const tap = (x, y, button) => heard.pointerdown({ clientX: x, clientY: y, target: { closest: () => button } })
  tap(10, 10, true)
  assert.equal(firstTap(), undefined)
  assert.equal(ring.hidden, true)
  heard.pointerdown({ clientX: 9, clientY: 9, button: 2, target: {} }) // The right button is no tap.
  assert.equal(firstTap(), undefined)
  tap(50, 80)
  tap(100, 20)
  assert.deepEqual(firstTap(), { x: 0.25, y: 0.8, mouse: false })
  assert.deepEqual([ring.hidden, ring.style], [false, { left: '100px', top: '20px' }])
  ready()
  tap(8, 8)
  assert.equal(ring.style.left, '100px')
})

test('the hidden time of a start counts each time away, also the one that still runs', (t) => {
  let now = 100
  t.mock.method(performance, 'now', () => now)
  const show = (hidden, at) => { now = at; document.hidden = hidden; heard.visibilitychange() }
  const hidden = countHidden()
  show(true, 1000)
  show(false, 4000)
  now = 9000
  assert.equal(hidden(), 3000)
  show(true, 10000)
  now = 10500
  assert.equal(hidden(), 3500)
  const behind = countHidden() // The page opened behind another one.
  show(false, 11000)
  assert.deepEqual([hidden(), behind()], [4000, 500])
})

test('after a start in the background only a very long first picture sets the first size', () => {
  assert.equal(pictureCounts(8, 0, 0), true)
  assert.equal(pictureCounts(140, 0, 0), true)
  assert.equal(pictureCounts(40, 3000, 3000), false) // The page was hidden before: the GPU is not at its speed yet.
  assert.equal(pictureCounts(100, 3000, 3000), false)
  assert.equal(pictureCounts(140, 3000, 3000), true) // A very slow device must still get a small picture.
  assert.equal(pictureCounts(140, 0, 500), false) // Hidden during the measurement.
  assert.equal(pictureCounts(140, 3000, 3500), false)
})

test('M turns the sound off, but not in a game that takes the letters', () => {
  const muted = [], keys = [], { addEventListener: add } = globalThis, { querySelector } = document
  globalThis.addEventListener = (type, f) => { if (type === 'keydown') keys.push(f) }
  document.querySelector = () => ({ setAttribute() {}, addEventListener() {} })
  try { bindMute((off) => muted.push(off)) } finally { globalThis.addEventListener = add; document.querySelector = querySelector }
  const press = () => keys[0]({ code: 'KeyM' })
  followMenu({ letters: false })
  press()
  assert.deepEqual(muted, [])
  followMenu({ letters: true })
  press()
  followMenu({}) // A build from before `Asks.letters`.
  press()
  assert.deepEqual(muted, [true, false])
})

test('the site asks two times for the GPU, and says at once that there is none', async () => {
  const source = readFileSync(new URL('../../site/support.js', import.meta.url), 'utf8')
  for (const [answers, yes, most] of [[[null, {}], true, 2], [[null, null], false, 2], [undefined, false, 0], [[{}], true, 1]]) {
    let asked = 0
    const why = { hidden: true }, gpu = answers && { requestAdapter: async () => answers[asked++] }
    const world = { navigator: { gpu }, isSecureContext: true, document: { querySelector: () => why, body: { classList: { add() {} } } } }
    assert.equal(await runInNewContext(`${source}\ndrawable`, world), yes)
    assert.deepEqual([asked, why.hidden], [most, yes])
  }
})
