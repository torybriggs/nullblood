// `tools/exports`: the packages in `web/` after an update of the engine, in a workspace of its own.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('../..', import.meta.url))
const types = 'pub struct World {}\npub struct Picture {}\n'

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-exports-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const part of ['tools/exports', 'tools/cpu', 'tools/lib', 'host/web', 'workspace.blood']) cpSync(join(here, part), join(dir, part), { recursive: true })
  const at = (file) => join(dir, file), read = (file) => readFileSync(at(file), 'utf8')
  const write = (file, text) => { mkdirSync(dirname(at(file)), { recursive: true }); writeFileSync(at(file), text) }
  const game = (name, code) => { write(`games/${name}/package.blood`, `Package { name: "${name}" }\n`); write(`games/${name}/${name}.blood`, code) }
  const run = (tool, ...args) => spawnSync(at(tool), args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ICHOR_CPU: '1', PATH: `${at('bin')}:${process.env.PATH}` } })
  return { at, read, write, game, run }
}

test('after an update each command makes all old packages new, and it makes no new ones', (t) => {
  const { at, read, write, game, run } = workspace(t)
  for (const name of ['one', 'two', 'three']) game(name, types)
  assert.equal(run('tools/exports', 'one', 'two').status, 0)
  const good = read('web/two/exports.blood')
  assert.match(good, /two\.World/)
  const before = statSync(at('web/one/exports.blood')).mtimeMs
  for (const [tool, ...args] of [['tools/exports', 'one'], ['tools/exports'], ['tools/cpu', 'blood', 'test', 'one']]) {
    write('web/two/exports.blood', 'old')
    write('bin/blood', '#!/bin/sh\ncat web/two/exports.blood\n'); chmodSync(at('bin/blood'), 0o755)
    const { status, stdout, stderr } = run(tool, ...args)
    assert.equal(status, 0, stderr)
    assert.equal(read('web/two/exports.blood'), good)
    if (tool === 'tools/cpu') assert.equal(stdout, good) // It was new before `blood` started.
  }
  assert.equal(statSync(at('web/one/exports.blood')).mtimeMs, before) // A file with the same text stays.
  assert.ok(!existsSync(at('web/three')))
  assert.equal(run('tools/exports', '--all').status, 0)
  assert.ok(existsSync(at('web/three/exports.blood')))
})

test('a package has the parts that its game has now', (t) => {
  const { at, write, game, run } = workspace(t)
  game('duel', types + 'impl nullblood.duel.Duel for World {}\n')
  run('tools/exports', 'duel')
  assert.ok(existsSync(at('web/duel/duel.blood')) && !existsSync(at('web/duel/level.blood')))
  game('duel', types + 'impl nullblood.level.Stage for World {}\n')
  run('tools/exports')
  assert.ok(!existsSync(at('web/duel/duel.blood')) && existsSync(at('web/duel/level.blood')))
  game('duel', 'pub struct World {}\n') // It lost its picture.
  write('web/motionduel/package.blood', 'Package { name: "motionduel" }\n') // The package that `tools/motion` builds now.
  assert.equal(run('tools/exports').status, 0)
  assert.ok(!existsSync(at('web/duel/package.blood')) && !existsSync(at('web/duel/exports.blood')))
  assert.ok(existsSync(at('web/motionduel/package.blood')))
  const { status, stderr } = run('tools/exports', 'duel')
  assert.equal(status, 3)
  assert.match(stderr, /no `pub struct Picture`/)
})
