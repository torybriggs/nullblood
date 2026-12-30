import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const lib = join(import.meta.dirname, '../../tools/lib/changed.sh')
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }

test('tools/check speaks of skills/ only when this checkout changed them, not when an update of the engine did', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-changed-')), engine = join(dir, 'engine'), mine = join(dir, 'mine')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (cwd, ...args) => { const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t', ...args], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr) }
  const write = (cwd, text) => { mkdirSync(join(cwd, 'skills'), { recursive: true }); writeFileSync(join(cwd, 'skills/page.md'), text) }
  const changed = (cwd) => { const r = spawnSync('sh', ['-euc', `. "${lib}"; if changed_here skills; then echo yes; else echo no; fi`], { cwd, env, encoding: 'utf8' }); assert.equal(r.stderr, ''); return r.stdout.trim() }
  mkdirSync(engine)
  git(engine, 'init', '-q', '-b', 'main'); write(engine, 'one\n'); git(engine, 'add', '.'); git(engine, 'commit', '-qm', 'one')
  git(dir, 'clone', '-q', engine, mine)
  git(mine, 'switch', '-qc', 'pulse')
  assert.equal(changed(mine), 'no')

  // The engine changes the page. The branch of the game takes it, and the local `main` stays old.
  for (const name of ['origin', 'engine']) {
    write(engine, `for ${name}\n`); git(engine, 'commit', '-qam', name)
    if (name === 'engine') git(mine, 'remote', 'rename', 'origin', 'engine')
    git(mine, 'fetch', '-q', name)
    assert.equal(changed(mine), 'no', `${name}, before the update`)
    git(mine, 'merge', '-q', '--no-edit', `${name}/main`)
    assert.equal(changed(mine), 'no', `${name}, after the update`)
  }

  write(mine, 'my own\n')
  assert.equal(changed(mine), 'yes', 'no commit yet')
  git(mine, 'commit', '-qam', 'my own')
  assert.equal(changed(mine), 'yes', 'in a commit')

  // A person who works on `main` itself.
  git(mine, 'switch', '-q', 'main'); git(mine, 'merge', '-q', 'pulse')
  assert.equal(changed(mine), 'yes', 'on main')

  // With no remote, as in a repository with several worktrees, `main` is the start.
  git(engine, 'switch', '-qc', 'work')
  assert.equal(changed(engine), 'no')
  write(engine, 'four\n'); git(engine, 'commit', '-qam', 'four')
  assert.equal(changed(engine), 'yes')
})
