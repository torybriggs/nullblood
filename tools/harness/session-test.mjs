// tools/session from the outside: step, look, go back, try again, a knob, and the file for tools/play. Use the Kite build.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { root } from '../lib/files.mjs'

const run = promisify(execFile), folder = join(root, '.build/kite')
mkdirSync(folder, { recursive: true })
const session = async (...a) => {
  const { stdout } = await run(join(root, 'tools/session'), a, { cwd: root }).catch((e) => { if (e.stdout) return e; throw e }) // A condition that did not come true has code 1.
  return JSON.parse(stdout)
}
const picture = async () => { const { picture, ...rest } = await session('look'); assert.deepEqual([rest.note, rest.errors, rest.error], [undefined, undefined, undefined]); return readFileSync(picture) }

try {
  const start = await session('open', 'kite', '--device', 'phone', '--saved', 'best=7', '--built')
  assert.equal(start.state.best, 7)
  const a = await session('do', '8 hold .5,.5; 8 idle; 8 hold .5,.5; 16 idle')
  assert.equal(a.tick, 40)
  assert.ok(a.changed.includes('started false -> true'))
  const seen = await picture()
  assert.equal((await session('do', '900 idle', '--until', 'dist >= 400')).met, true)
  const other = await picture()
  assert.ok(!seen.equals(other))
  // Again from the same tick: the same state and the same picture.
  assert.equal((await session('to', '40')).hash, a.hash)
  assert.ok(seen.equals(await picture()))
  // The start is a place to go back to, with the save.
  assert.equal((await session('to', '0')).hash, start.hash)
  assert.equal((await session('state', 'best')).state, 7)
  const again = await session('do', '8 hold .5,.5; 8 idle; 8 hold .5,.5; 16 idle')
  assert.equal(again.hash, a.hash)
  assert.equal((await session('do', '10 idle', '--until', 'score >= 99')).met, false)
  assert.match((await session('back', '9000')).note ?? '', /^$|the past starts/)
  // A new screen size in play: `back` brings the old one.
  const small = await picture()
  await session('screen', 'phone-large-land')
  await session('do', '20 idle')
  const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)]
  assert.notDeepEqual(size(await picture()), size(small))
  await session('back', '21')
  assert.deepEqual(size(await picture()), size(small))
  // A wrong knob is refused, and it does not stay in the run.
  assert.match((await session('tune', 'nothing=1')).error, /no knob/)
  assert.equal((await session('do', '5 idle')).error, undefined)
  await picture()
  console.log('step, look, back and again give the same state and the same picture')
} finally { await session('close', '--in', 'kite').catch(() => {}) }
