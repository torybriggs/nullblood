import assert from 'node:assert/strict'
import { test } from 'node:test'

test('a leave gives each thing back one time and ends the start', async (t) => {
  const on = {}
  let reloads = 0
  t.mock.method(console, 'error', () => {})
  globalThis.addEventListener = (type, run) => { on[type] = run }
  globalThis.location = { reload: () => { reloads++ } }
  const { hasLeft, here, onLeave } = await import('../leave.js')
  const log = []
  onLeave(() => log.push('device'))
  onLeave(() => log.push('canvas'))
  onLeave(() => { throw Error('the record is refused') })
  on.pageshow()
  assert.equal(reloads, 0)
  assert.equal(await here(7), 7)
  await assert.rejects(here(Promise.reject(Error('no file'))), /no file/)

  let give
  here(new Promise((resolve) => { give = resolve })).then(() => log.push('late step'), () => log.push('late error'))
  here(Promise.reject(Error('aborted'))).then(() => log.push('late step'), () => log.push('late error'))
  on.pagehide()
  on.pagehide() // A reload of a page that comes back sends it again.
  give()
  onLeave(() => log.push('late device'))
  await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(log, ['canvas', 'device', 'late device'])
  assert.equal(hasLeft(), true)
  on.pageshow()
  assert.equal(reloads, 1)
})
