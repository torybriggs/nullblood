// The worker of `late.js` with false pictures: it has no canvas here, but the order of the messages and the end of each picture are real.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCutter, createLate } from '../late.js'

let open = 0
const picture = (width, height) => { open++; return { width, height, close() { open-- } } }
globalThis.createImageBitmap = async (from, ...how) => {
  if (from === 'bad') throw Error('no picture')
  const [, , width, height] = how
  return width ? picture(width, height) : how[0].resizeWidth ? picture(how[0].resizeWidth, how[0].resizeHeight) : picture(8, 8)
}
const workers = []
globalThis.console.warn = () => {}
/** A worker in this thread. With `dies` it stops at its first message. */
const worker = (dies = false) => class {
  constructor() { workers.push(this); this.cut = createCutter((data) => queueMicrotask(() => { if (!this.gone) this.onmessage({ data }) })) }
  postMessage(message) { if (this.gone) return; if (dies) queueMicrotask(() => this.onerror()); else this.cut(message) }
  terminate() { this.gone = true }
}
const size = { width: 8, height: 8 }

test('the worker gives a picture in parts or whole, and nothing of it stays', async () => {
  globalThis.Worker = worker()
  const late = createLate()
  assert.equal(workers.length, 0, 'no worker before the first picture')
  const image = await late.open('file', size)
  for (const [y, rows] of [[0, 4], [4, 4]]) {
    const part = await image.rows(y, rows)
    assert.deepEqual([part.source.height, part.y, open], [rows, 0, 2])
    part.close()
  }
  image.close()
  assert.equal(open, 0)
  const all = await late.open('file', size), part = await all.rows(0, 8)
  assert.deepEqual([part.source.height, open], [8, 1], 'a full picture needs no cut')
  part.close()
  all.close()
  assert.deepEqual([open, workers.length], [0, 1])
  await assert.rejects(late.open('bad', size), /no picture/)
  const next = await late.open('file', { width: 4, height: 4 })
  const small = await next.rows(0, 4)
  assert.equal(small.source.width, 4)
  small.close()
  next.close()
  assert.equal(open, 0)
})

test('a new run stops the worker, and the old picture does not touch the new one', async () => {
  globalThis.Worker = worker()
  const late = createLate(), old = await late.open('file', size), wait = old.rows(0, 4)
  late.end()
  await assert.rejects(wait, /started again/)
  const image = await late.open('file', size)
  old.close()
  const part = await image.rows(0, 4)
  assert.equal(part.source.height, 4)
})

test('with no worker, or with one that stops, the page decodes the picture', async () => {
  for (const kind of [undefined, worker(true)]) {
    globalThis.Worker = kind
    const late = createLate(), image = await late.open('file', size), part = await image.rows(4, 4)
    assert.deepEqual([part.source.height, part.y], [8, 4])
    await assert.rejects(late.open('bad', size), /no picture/)
  }
})

test('a worker that stops in the middle of a picture stops no picture, also if no question waits then', { timeout: 2000 }, async () => {
  for (const waits of [true, false]) {
    globalThis.Worker = worker()
    open = 0
    const late = createLate(), image = await late.open('file', size), first = await image.rows(0, 4), mine = workers.at(-1)
    first.close()
    if (waits) mine.cut = () => queueMicrotask(() => mine.onerror()); else mine.onerror()
    const part = await image.rows(4, 4)
    assert.deepEqual([part.source.height, part.y], [8, 4], 'the page decodes the same picture again')
    part.close()
    image.close()
    assert.equal(open, 1, 'only the picture of the dead worker is left, and a real one frees it')
    const next = await late.open('file', size)
    assert.equal((await next.rows(0, 8)).source.height, 8)
    assert.equal(workers.at(-1), mine, 'no second worker')
  }
})
