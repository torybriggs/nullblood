// `tools/native-tests` and `tools/test`, each in a small workspace with a stand-in for Blood, which refuses a call without a test, as Blood does.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tools = fileURLToPath(new URL('../../tools/', import.meta.url))

// The answers of a computer with nothing to do, so that the state of this one does not stop a job.
const CALM = { MAC_HEAT: '/dev/null', ICHOR_HEAT: '/dev/null', ICHOR_QUIET: '/dev/null', ICHOR_PROOF: '/dev/null', MAC_FREE: '80', MAC_SWAP: '0', MAC_BUSY: '9', DISK_FREE: '1000' }

test('only a changed package runs, also one that needs it, and a package without a test never goes to Blood', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'nullblood-native-'))), dir = join(home, 'repo')
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const put = (file, text, mode = 0o644) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text, { mode }) }
  for (const file of ['native-tests', 'cpu', 'lib']) cpSync(join(tools, file), join(dir, 'tools', file), { recursive: true })
  put(join(dir, 'tools/harness/docs.mjs'), 'console.log("ok documents")\n')
  put(join(dir, 'skills/nullblood/SKILL.md'), '')
  put(join(dir, 'workspace.blood'), 'Workspace {\n    toolchain: "1.2.3"\n}\n')
  const pack = (name, needs, text) => {
    put(join(dir, name === 'nullblood' ? 'engine' : `games/${name}`, 'package.blood'), `Package { name: "${name}" deps: [${needs.map((n) => `Dep { name: "${n}" }`).join(', ')}] }\n`)
    put(join(dir, name === 'nullblood' ? 'engine' : `games/${name}`, 'a.blood'), text)
  }
  const ok = 'test "a" { assert true }\n'
  pack('nullblood', [], ok); pack('land', ['nullblood'], ok); pack('forge', ['land'], ok); pack('empty', ['nullblood'], '// test\n'); pack('other', ['nullblood'], ok)
  put(join(home, '.blood/bin/blood'), `#!/bin/sh
shift 3
mode=debug; [ "$1" != --release ] || { shift; mode=release; }
echo $mode $BLOOD_TEST_TIMEOUT_MS > "$HOME/mode"
echo "$@" >> "$HOME/calls"
case "$*" in *engine*) while [ -e "$HOME/slow" ]; do sleep 0.1; done ;; esac
grep -qs '^test' $(for p in "$@"; do echo $p/*.blood; done) || { echo 'refused : no matching tests'; exit 1; }
! grep -qs 'assert false' $(for p in "$@"; do echo $p/*.blood; done) || { echo 'x.a value is true (depth 0)'; echo '  fail cases=1: assert failed'; echo 'x.b falls (depth 0)'; echo '  crash cases=1: signal 11'; seq 60; echo 'listed=0 failed=1'; exit 1; }
echo 'ok listed=0 failed=0'
`, 0o755)
  const run = (...args) => {
    rmSync(join(home, 'calls'), { force: true })
    const r = spawnSync(join(dir, 'tools/native-tests'), args, { env: { ...process.env, ...CALM, BLOOD_TEST_TIMEOUT_MS: undefined, HOME: home, TOOL_SELF: '1', CPU_SLOTS: join(home, 'slots'), ICHOR_CPU: '', CPU_COUNT: '3' }, encoding: 'utf8', timeout: 60_000 })
    const calls = existsSync(join(home, 'calls')) ? readFileSync(join(home, 'calls'), 'utf8').trim().split(/\s+/).sort() : []
    return { code: r.status, text: r.stdout + r.stderr, calls }
  }
  const first = run()
  assert.equal(first.code, 0, first.text)
  assert.deepEqual(first.calls, ['engine', 'games/forge', 'games/land', 'games/other'])
  assert.match(first.text, /no tests: games\/empty/)
  assert.deepEqual(run().calls, [])
  const mode = () => readFileSync(join(home, 'mode'), 'utf8').trim()
  assert.equal(mode(), 'release 60000')
  assert.equal(run('--known', '--debug').code, 1) // A pass in release mode is no pass in debug mode.
  assert.deepEqual([run('--debug').calls, mode()], [first.calls, 'debug 120000'])
  assert.deepEqual([run('--known', '--debug').code, run('--known').code], [0, 0])
  put(join(dir, 'games/empty/a.blood'), 'pub fn f() {}\n') // The only change is in a package without a test.
  assert.deepEqual([run().code, run().calls], [0, []])
  put(join(dir, 'games/other/out/copy.blood'), ok) // A benchmark writes and removes such a file during a proof.
  assert.deepEqual(run().calls, [])
  put(join(dir, 'games/land/a.blood'), ok + '// new\n')
  assert.deepEqual(run().calls, ['games/forge', 'games/land'])
  put(join(dir, 'games/other/a.blood'), 'test "a" { assert false }\n')
  const failed = run()
  assert.equal(failed.code, 1)
  assert.match(failed.text, /x\.a value is true.*\n  fail cases=1: assert failed/) // Also when many tests pass after it.
  assert.match(failed.text, /x\.b falls.*\n  crash cases=1: signal 11/)
  assert.match(failed.text, /tools\/test <game> --debug/)
  assert.deepEqual([run().code, run().calls], [1, ['games/other']]) // A fault is never known.
  run('--debug')
  put(join(dir, 'games/other/a.blood'), ok + '// debug\n')
  run('--debug')
  assert.deepEqual([run().calls, mode()], [['games/other'], 'release 60000']) // A pass in debug mode is no pass in release mode.
  put(join(dir, 'games/other/a.blood'), 'test "a" { assert false }\n')
  put(join(home, 'slow'), ''); put(join(dir, 'engine/a.blood'), ok + '// new\n')
  const stopped = run('--stop') // In a proof the fault does not wait for the slow engine, which goes on until its file is gone.
  assert.equal(stopped.code, 3, stopped.text)
  assert.match(stopped.text, /fail cases=1: assert failed/)
  rmSync(join(home, 'slow'))
  // A job that waits for a slot ends too. Without its folder it would look for a slot for ever.
  const left = () => spawnSync('sh', ['-c', `lsof -a -c bash -c sh -d cwd -Fn | grep -c '^n${dir}$'`], { encoding: 'utf8' }).stdout.trim()
  for (const end = Date.now() + 60_000; left() !== '0' && Date.now() < end;) spawnSync('sleep', ['0.5'])
  assert.equal(left(), '0')
})

test('tools/test gives each test 60 s, 120 s with --debug, and the time of the caller when there is one', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'nullblood-limit-'))), dir = join(home, 'repo'), seen = join(home, 'seen')
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const put = (file, text, mode = 0o644) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text, { mode }) }
  cpSync(tools, join(dir, 'tools'), { recursive: true })
  cpSync(join(tools, '../engine/core/input.blood'), join(dir, 'engine/core/input.blood'))
  for (const file of ['exports', 'lib/packages.sh']) put(join(dir, 'tools', file), '#!/bin/sh\n', 0o755)
  put(join(dir, 'workspace.blood'), 'Workspace {\n    toolchain: "1.2.3"\n}\n')
  put(join(dir, 'games/land/package.blood'), 'Package { name: "land" }\n')
  put(join(home, '.blood/bin/blood'), `#!/bin/sh
case "$*" in *--release*) mode=release ;; *) mode=debug ;; esac
echo $mode $BLOOD_TEST_TIMEOUT_MS > "$HOME/seen"
echo '{ "ok": true, "passed": 1, "choices": [] }'
`, 0o755)
  const run = (limit, ...args) => {
    rmSync(seen, { force: true })
    const r = spawnSync(join(dir, 'tools/test'), ['land', ...args], { env: { ...process.env, ...CALM, BLOOD_TEST_TIMEOUT_MS: limit, HOME: home, TOOL_SELF: '1', CPU_SLOTS: join(home, 'slots'), ICHOR_CPU: '', CPU_COUNT: '3' }, encoding: 'utf8', timeout: 60_000 })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    return readFileSync(seen, 'utf8').trim()
  }
  assert.deepEqual([run(), run(undefined, '--debug'), run('180000'), run('180000', '--debug')], ['release 60000', 'debug 120000', 'release 180000', 'debug 180000'])
})
