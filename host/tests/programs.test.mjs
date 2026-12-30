// The programs that `tools/setup` does not install: a tool without one says so in one line, before its work.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const lib = new URL('../../tools/lib', import.meta.url).href
const has = (name) => spawnSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' }).stdout.trim()

/** A folder for PATH with only these programs. `uname` gives the system of the test. */
function programs(t, system, ...names) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-programs-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['sh', 'dirname', ...names]) symlinkSync(has(name), join(dir, name))
  writeFileSync(join(dir, 'uname'), `#!/bin/sh\necho ${system}\n`); chmodSync(join(dir, 'uname'), 0o755)
  return dir
}
/** Runs a module of tools/lib as if this were the other system. */
const as = (system, PATH, code) => spawnSync(process.execPath, ['--input-type=module', '-e', `Object.defineProperty(process, 'platform', { value: '${system}' }); process.argv[1] = 'tools/listen'; ${code}`], { cwd: root, encoding: 'utf8', env: { ...process.env, PATH } })
const SOUND = 'games/labrain/assets/nocturne.m4a', read = `const { readSound } = await import('${lib}/sound.mjs'); const s = readSound('${SOUND}'); console.log(s.rate, s.sides.length, s.sides[0].length)`

test('without ffmpeg a tool says in one line what to install', (t) => {
  const linux = as('linux', programs(t, 'Linux'), read)
  assert.equal(linux.status, 2)
  assert.equal(linux.stderr, 'tools/listen needs ffmpeg, and this computer does not have it. Install it: the package ffmpeg of your Linux.\n')
  const mac = as('darwin', programs(t, 'Darwin'), `const { need } = await import('${lib}/os.mjs'); need('sh', 'cwebp')`)
  assert.equal(mac.stderr, 'tools/listen needs cwebp, and this computer does not have it. Install it: brew install webp.\n')
})
test('a tool that needs a Mac says so in one line', (t) => {
  const { status, stderr } = as('linux', programs(t, 'Linux'), `const { needMac } = await import('${lib}/os.mjs'); needMac('tools/cuts')`)
  assert.equal(status, 2)
  assert.equal(stderr, 'tools/cuts works only on a Mac.\n')
})
test('Linux reads a sound that is not WAV', { skip: !has('ffmpeg') && 'no ffmpeg here' }, (t) => {
  const { stdout, stderr } = as('linux', programs(t, 'Linux', 'ffmpeg'), read)
  assert.match(stdout, /^48000 2 22[67]\d{4}\n$/, stderr)
})
