// A new game and its options: a person keeps a game in a copy of this repository and takes newer engines.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { root } from '../../tools/lib/files.mjs'

test('a new game changes no shared file, so a newer engine merges with no conflict', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-new-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
  for (const name of Object.keys(env)) if (/^GIT_(?!CONFIG_)/.test(name)) delete env[name]
  // Without `maintenance.auto`, Git can still write in the folder after the last command, while the test removes it.
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t', '-c', 'maintenance.auto=false', ...args], { cwd: dir, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout.trim() }
  for (const path of ['tools/new', 'tools/lib', 'skills/nullblood/assets', 'site/games.json', 'workspace.blood']) { mkdirSync(dirname(join(dir, path)), { recursive: true }); cpSync(join(root, path), join(dir, path), { recursive: true }) }
  git('init', '-q', '-b', 'main'); git('add', '.'); git('commit', '-qm', 'engine 1'); git('branch', 'engine')
  for (const args of [['hop'], ['hill', '3d']]) assert.equal(spawnSync('tools/new', args, { cwd: dir }).status, 0)
  assert.equal(git('status', '--porcelain'), '?? games/')
  assert.ok(existsSync(join(dir, 'games/hop/package.blood')) && existsSync(join(dir, 'games/hill/package.blood')))
  git('add', 'games/hop', 'games/hill'); git('commit', '-qm', 'my games')
  // The engine gets a game, a card and a member of the workspace in the same time.
  git('checkout', '-q', 'engine')
  cpSync(join(dir, 'skills/nullblood/assets/game2d'), join(dir, 'games/ours'), { recursive: true })
  const list = JSON.parse(readFileSync(join(dir, 'site/games.json')))
  list.games.push({ id: 'ours' }); writeFileSync(join(dir, 'site/games.json'), JSON.stringify(list, null, 2))
  appendFileSync(join(dir, 'workspace.blood'), '// 2\n')
  git('add', '.'); git('commit', '-qm', 'engine 2')
  git('checkout', '-q', 'main'); git('merge', '-q', '--no-edit', 'engine')
  assert.deepEqual(git('ls-tree', '--name-only', 'HEAD', 'games/').split('\n'), ['games/hill', 'games/hop', 'games/ours'])
})

test('the ticks of the pictures have one name, and an old name says it', () => {
  for (const [tool, old] of [['tools/test', '--shot'], ['tools/shot', '--frames'], ['tools/screen', '--at'], ['tools/motion', '--at'], ['tools/play', '--shot'], ['native/pictures', '--at']]) {
    const { status, stderr } = spawnSync(join(root, tool), ['gilt', old, '60'], { encoding: 'utf8' })
    assert.equal(status, 2, `${tool}: ${stderr}`)
    assert.match(stderr, new RegExp(`^${tool}: there is no ${old}\\. .*--shots`))
  }
  for (const [option, says] of [['--frames', /--frames takes a folder.*--shots 30,60/], ['--at', /--at takes one tick.*--shots 30,60/]]) {
    const { status, stderr } = spawnSync(join(root, 'tools/play'), ['gilt', option, '30,60'], { encoding: 'utf8' })
    assert.equal(status, 1)
    assert.match(stderr, says)
  }
})
