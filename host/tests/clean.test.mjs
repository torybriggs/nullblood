// `tools/clean` removes only old stores of our own form.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clean = fileURLToPath(new URL('../../tools/clean', import.meta.url)), CHECKOUT = '0123456789ab'

/** A folder with stores. `make(path, parts, minutes)` gives a store with these folders and one file in each, last used so many minutes ago. */
function place(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-clean-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const make = (path, parts, minutes) => {
    for (const part of parts) { mkdirSync(join(dir, path, part), { recursive: true }); writeFileSync(join(dir, path, part, 'file'), '') }
    if (path.startsWith('build/')) writeFileSync(join(dir, path + '.lock'), dir) // As `tools/build` does.
    execFileSync('find', [join(dir, path), ...existsSync(join(dir, path + '.lock')) ? [join(dir, path + '.lock')] : [], '-exec', 'touch', '-d', new Date(Date.now() - minutes * 60000).toISOString().slice(0, 19) + 'Z', '{}', '+'])
  }
  const run = (more = {}) => execFileSync(clean, [], { encoding: 'utf8', env: { ...process.env, STORES: dir, DISK_FREE: '100', OUR_FOLDERS: '/nowhere', KEEP_MINUTES: '', ...more } })
  return { dir, make, run, has: (path) => existsSync(join(dir, path)) }
}
const BUILD = ['k2-cache', 'k2-objects'], TEST = ['k2', 'k2-cache', 'k2-tests', 'test-runs']

test('old stores go, and used ones stay', (t) => {
  const { make, run, has } = place(t)
  make(`build/${CHECKOUT}/kite`, BUILD, 200); make(`build/${CHECKOUT}/slumberfell`, BUILD, 100)
  make(`tests/${CHECKOUT}/1`, TEST, 200); make(`tests/${CHECKOUT}/2`, TEST, 100)
  make(`tests/${CHECKOUT}/5`, ['check', 'test'].flatMap((run) => TEST.map((part) => `${run}/${part}`)), 200)
  make('publish-123/spin', BUILD, 200)
  assert.match(run(), /4 stores removed/)
  assert.deepEqual(['build/0123456789ab/kite', 'tests/0123456789ab/1', 'tests/0123456789ab/5', 'publish-123/spin'].filter(has), [])
  assert.ok(has(`build/${CHECKOUT}/slumberfell`) && has(`tests/${CHECKOUT}/2`))
  assert.match(run({ DISK_FREE: '39' }), /2 stores removed/, 'below 40 GB the limit is one hour')
})

test('the store of a package with `ffi:` goes too', (t) => {
  const { make, run, has } = place(t), at = (name) => `build/${CHECKOUT}/${name}`
  make(at('motionkite'), ['ffi-symbols', ...BUILD], 200)
  make(at('native-mac-kite'), ['ffi-symbols', ...BUILD], 100)
  make(at('kernels'), ['ffi-symbols', 'k2', ...BUILD], 200) // `bench/kernels/build` also runs `blood check` in it.
  make(at('spin'), ['ffi-symbols', 'k2-cache'], 200); make(at('shelf'), ['ffi-symbols', 'notes', ...BUILD], 200); make(at('smelt'), ['k2', ...BUILD], 200)
  assert.match(run(), /2 stores removed/)
  assert.deepEqual(['motionkite', 'kernels', 'native-mac-kite', 'spin', 'shelf', 'smelt'].filter((name) => has(at(name))), ['native-mac-kite', 'spin', 'shelf', 'smelt'])
})

test('the store of a build that stopped early goes when it is old', (t) => {
  const { make, run, has } = place(t), at = (name) => `build/${CHECKOUT}/${name}`
  make(at('kite'), ['k2-cache'], 200); make(at('spin'), ['k2-cache'], 100)
  assert.match(run(), /1 stores removed/)
  assert.deepEqual([has(at('kite')), has(at('spin'))], [false, true])
})

test('an old store with no lock file goes at once, also when an earlier look left an empty one', (t) => {
  const { dir, make, run, has } = place(t), at = (name) => `build/${CHECKOUT}/${name}`
  for (const [name, minutes] of [['kernels-fx', 200], ['kite', 200], ['spin', 100]]) { make(at(name), BUILD, minutes); rmSync(join(dir, at(name) + '.lock')) }
  writeFileSync(join(dir, at('kite') + '.lock'), '')
  assert.match(run(), /2 stores removed/)
  assert.deepEqual(['kernels-fx', 'kite', 'spin'].filter((name) => has(at(name))), ['spin'])
})

test('a folder with anything else in it stays', (t) => {
  const { dir, make, run, has } = place(t)
  const kept = [`build/${CHECKOUT}/kite`, `tests/${CHECKOUT}/1`, `tests/${CHECKOUT}/5`, 'publish-123/spin', 'publish/spin', `tests/${CHECKOUT}/cliff`, 'tests/surface', 'budget/949d9707']
  for (const path of kept) make(path, [...BUILD, ...path.startsWith('publish/') || path.includes('surface') || path.includes('cliff') ? [] : ['notes']], 9000)
  make('elsewhere', BUILD, 9000)
  symlinkSync(join(dir, 'elsewhere'), join(dir, `tests/${CHECKOUT}/2`))
  assert.match(run(), /0 stores removed/)
  assert.deepEqual([...kept, 'elsewhere'].filter((path) => !has(path)), [])
})
