// `tools/merge` in a small repository with a short proof: a file `bad` breaks it, with a file `held` it waits for `go()`, with a file
// `slow` it takes that many seconds, and it makes a page in dist/.
import test, { suite } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { until } from './lib/wait.mjs'

const tools = fileURLToPath(new URL('../../tools/', import.meta.url))

/** `limit`: seconds of a proof. Only the test of the limit needs a short one: under a high load each proof takes some seconds. */
function repository(t, limit = 60) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'ichor-merge-'))), dir = join(home, 'main')
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const env = { ...process.env, HOME: home, GIT_CONFIG_GLOBAL: join(home, 'git'), MERGE_LIMIT: `${limit}` }
  delete env.MERGE_SELF
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  mkdirSync(join(dir, 'tools/lib'), { recursive: true })
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Test\nemail = test@example.com\n')
  for (const file of ['merge', 'lib/args.mjs', 'lib/swap.sh']) cpSync(join(tools, file), join(dir, 'tools', file))
  writeFileSync(join(dir, 'tools/prove'), `#!/bin/sh
echo proof >> "$HOME/proofs"
[ "$1" != --documents ] || { echo plays=documents; exit 0; }
[ ! -e slow ] || sleep "$(cat slow)"
[ ! -e held ] || until [ -e "$HOME/go" ]; do sleep 0.05; done
rm -rf dist; mkdir -p dist/page; ls > dist/page/files
[ ! -e bad ] || { echo 'FAIL the bad file'; exit 1; }
for bad in games/*/bad; do [ ! -e "$bad" ] || { echo "FAIL $(basename "$(dirname "$bad")")/win.play"; exit 1; }; done
echo plays=1
`, { mode: 0o755 })
  writeFileSync(join(dir, '.gitignore'), 'dist/\n.build/\n')
  execFileSync('git', ['init', '-q', '-b', 'main', dir], { env })
  git('add', '.'); git('commit', '-qm', 'start')
  /** A branch from the first commit with these files. */
  const branch = (name, files) => {
    git('checkout', '-q', '-b', name)
    for (const [file, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text) }
    git('add', '.'); git('commit', '-qm', name); git('checkout', '-q', 'main')
  }
  const merge = (...names) => {
    const child = spawn(join(dir, 'tools/merge'), names, { cwd: dir, env })
    // Not `exit`: the last text can come after it.
    const done = new Promise((done) => child.on('close', (code) => { ended = true; done({ code, text }) }))
    let text = '', ended = false
    for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (d) => { text += d })
    const says = async (word) => {
      while (!text.includes(word)) {
        assert.ok(!ended, `ended with no "${word}": ${text}`)
        await new Promise((next) => setTimeout(next, 20))
      }
    }
    return { child, done, says }
  }
  /** The proofs with a file `held` go on. So a test does not guess how long a full Mac needs for its other callers. */
  const go = () => writeFileSync(join(home, 'go'), '')
  const proofs = () => readFileSync(join(home, 'proofs'), 'utf8').trim().split('\n').length
  const page = () => readFileSync(join(dir, 'dist/page/files'), 'utf8')
  /** Nothing stays behind after a merge. */
  const tidy = () => {
    assert.equal(existsSync(join(dir, '.git/ichor-merge.lock')), false)
    assert.deepEqual(readdirSync(join(dir, '.git/ichor-merge.queue')), [])
    assert.equal(git('status', '--porcelain'), '')
  }
  return { dir, env, git, branch, merge, go, proofs, page, tidy }
}

// They wait most of the time, so they run together.
suite('tools/merge', { concurrency: 4 }, () => {
  test('a good branch comes to main with its pages, and a bad one or a conflict changes nothing', async (t) => {
    const { git, branch, merge, page, tidy } = repository(t)
    branch('good', { a: '1' }); branch('broken', { bad: '' }); branch('other', { a: '2' }); branch('fine', { fine: '' })
    const good = await merge('good').done
    assert.equal(good.code, 0, good.text)
    assert.match(good.text, /plays=1\nmerged good@\w+ at/)
    assert.match(page(), /^a$/m)
    const at = git('rev-parse', 'main'), before = page()
    const broken = await merge('broken').done
    assert.equal(broken.code, 1)
    assert.match(broken.text, /FAIL the bad file[^]*REFUSED broken@/)
    assert.equal(git('rev-parse', 'main'), at)
    assert.equal(page(), before)
    const first = merge('other')
    await new Promise((go) => setTimeout(go, 50))
    assert.equal((await merge('fine').done).code, 0) // It waits behind the conflict, and the conflict does not stop it.
    const other = await first.done
    assert.equal(other.code, 1)
    assert.match(other.text, /CONFLICT other: a/)
    assert.doesNotMatch(other.text, /proof of/)
    assert.equal((await merge('nothing').done).code, 2)
    tidy()
  })

  test('branches that wait get one proof together, and one bad branch does not stop the others', async (t) => {
    const { git, branch, merge, go, proofs, tidy } = repository(t)
    branch('first', { held: '' }); branch('c', { c: '' }); branch('broken', { bad: '' }); branch('d', { d: '' })
    const first = merge('first')
    await first.says('proof of')
    const both = [merge('c'), merge('d')]
    for (const m of both) await m.says('waiting for')
    go()
    assert.deepEqual((await Promise.all([first, ...both].map((m) => m.done))).map((r) => r.code), [0, 0, 0])
    assert.equal(proofs(), 2)
    branch('e', { e: '' }); branch('f', { f: '' })
    const lead = merge('e')
    await lead.says('proof of')
    const rest = [merge('broken'), merge('f')]
    assert.deepEqual((await Promise.all([lead, ...rest].map((m) => m.done))).map((r) => r.code), [0, 1, 0])
    assert.equal(git('ls-files', 'bad'), '')
    assert.equal(git('ls-files', 'f'), 'f')
    tidy()
  })

  test('a proof with no end stops at the limit, and a dead holder does not keep the lock', async (t) => {
    const { dir, env, branch, merge, tidy } = repository(t, 3)
    branch('hang', { slow: '60' }); branch('good', { a: '' })
    mkdirSync(join(dir, '.git/ichor-merge.lock'))
    writeFileSync(join(dir, '.git/ichor-merge.lock/pid'), '999999')
    const hang = await merge('hang').done
    assert.equal(hang.code, 1)
    assert.match(hang.text, /FAIL no end in 3 s/)
    env.MERGE_LIMIT = '60' // The next proofs must not meet the limit on a slow computer.
    const stopped = merge('hang')
    await stopped.says('proof of')
    stopped.child.kill('SIGTERM')
    assert.equal((await stopped.done).code, 143)
    assert.equal((await merge('good').done).code, 0)
    tidy()
  })

  test('a killed caller leaves no proof behind, and a merge takes the commit that it was asked for', async (t) => {
    const { dir, git, branch, merge, go, page, tidy } = repository(t)
    branch('long', { held: '' }); branch('good', { a: '' })
    const killed = merge('long')
    await killed.says('proof of')
    // The number of the proof comes after the text: a moment, and longer on a full Mac.
    const proof = join(dir, '.git/ichor-merge.lock/proof')
    await until(() => existsSync(proof) && readFileSync(proof, 'utf8'))
    const group = readFileSync(proof, 'utf8')
    assert.match(group, /^\d+$/)
    killed.child.kill('SIGKILL')
    assert.equal((await merge('good').done).code, 0)
    assert.throws(() => process.kill(-group, 0), { code: 'ESRCH' })
    assert.match(page(), /^a$/m)
    const asked = git('rev-parse', 'long'), long = merge('long')
    await long.says('proof of')
    git('worktree', 'add', '-q', join(dir, '.build/other'), 'long')
    execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'later'], { cwd: join(dir, '.build/other'), env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com' } })
    go()
    assert.equal((await long.done).code, 0)
    assert.equal(git('merge-base', '--is-ancestor', asked, 'main'), '')
    assert.throws(() => git('merge-base', '--is-ancestor', 'long', 'main'))
    tidy()
  })

  test('a main checkout on another branch stops the merge before a change', async (t) => {
    const { git, branch, merge, go } = repository(t)
    branch('long', { held: '' })
    const at = git('rev-parse', 'main'), long = merge('long')
    await long.says('proof of')
    git('checkout', '-q', '-b', 'side')
    go()
    const { code, text } = await long.done
    assert.equal(code, 2)
    assert.match(text, /not on main/)
    assert.equal(git('rev-parse', 'main'), at)
    assert.equal(git('rev-parse', 'side'), at)
  })

  test('after a failure the branch that changed the failed game waits, and the others get one proof', async (t) => {
    const { git, branch, merge, go, proofs, tidy } = repository(t)
    branch('lead', { held: '' }); branch('b', { b: '' }); branch('broken', { 'games/hop/bad': '' }); branch('c', { c: '' }); branch('d', { 'games/run/d': '' })
    const lead = merge('lead')
    await lead.says('proof of')
    const rest = [merge('b'), merge('broken'), merge('c'), merge('d')]
    for (const m of rest) await m.says('waiting for')
    go()
    const all = await Promise.all([lead, ...rest].map((m) => m.done))
    assert.deepEqual(all.map((r) => r.code), [0, 0, 1, 0, 0])
    assert.equal(proofs(), 4) // The first, all four, the three good ones, the bad one.
    assert.match(all.map((r) => r.text).join('\n'), /now without broken@/)
    assert.equal(git('ls-files', 'games'), 'games/run/d')
    tidy()
  })

  test('a new request replaces the one that waits, and the order file goes before the time', async (t) => {
    const { dir, git, branch, merge, go, tidy } = repository(t)
    branch('lead', { held: '' }); branch('a', { a: '' }); branch('b', { b: '' })
    const lead = merge('lead')
    await lead.says('proof of')
    const old = merge('a')
    await old.says('waiting for')
    const b = merge('b')
    await b.says('waiting for')
    git('worktree', 'add', '-q', join(dir, '.build/other'), 'a')
    execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'later'], { cwd: join(dir, '.build/other') })
    const renewed = merge('a'), { code, text } = await old.done
    assert.equal(code, 3)
    assert.match(text, /REPLACED a@/)
    writeFileSync(join(dir, '.git/ichor-merge.order'), 'b\n')
    go()
    const [first, second] = await Promise.all([renewed.done, b.done])
    assert.deepEqual([first.code, second.code, (await lead.done).code], [0, 0, 0])
    assert.match(second.text, /merged b@\w+ at/)
    assert.match(first.text, /merged a@\w+ at/)
    assert.equal(git('merge-base', '--is-ancestor', 'a', 'main'), '')
    assert.match((await merge('b').done).text, /in main already/)
    tidy()
  })

  test('an empty answer of ps and a lost ticket do not stop a caller', async (t) => {
    const { dir, branch, merge, go, env, tidy } = repository(t)
    branch('lead', { held: '' }); branch('a', { a: '' })
    // Each second answer is empty.
    writeFileSync(join(env.HOME, 'ps'), `#!/bin/sh\nif [ -e "$HOME/odd" ]; then rm -f "$HOME/odd"; exec ps "$@"; fi\ntouch "$HOME/odd"\n`, { mode: 0o755 })
    env.MERGE_PS = join(env.HOME, 'ps')
    const lead = merge('lead')
    await lead.says('proof of')
    const a = merge('a')
    await a.says('waiting for')
    const queue = join(dir, '.git/ichor-merge.queue')
    for (const f of readdirSync(queue)) rmSync(join(queue, f), { force: true })
    go()
    assert.deepEqual([(await lead.done).code, (await a.done).code], [0, 0])
    tidy()
  })

  test('documents alone get a short proof, and the pages stay', async (t) => {
    const { git, branch, merge, page, tidy } = repository(t)
    branch('a', { a: '' }); branch('words', { 'docs/a.md': 'a', 'README.md': 'b' })
    assert.equal((await merge('a').done).code, 0)
    const before = page(), { code, text } = await merge('words').done
    assert.equal(code, 0, text)
    assert.match(text, /plays=documents\nmerged words@/)
    assert.equal(page(), before)
    assert.equal(git('ls-files', 'docs'), 'docs/a.md')
    tidy()
  })
})
