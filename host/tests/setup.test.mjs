// tools/setup on a computer that lacks something. `brew`, `curl`, `npm`, `uname` and `node` are false programs, so nothing is installed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { root } from '../../tools/lib/files.mjs'
import { version } from '../../tools/lib/blood.mjs'

const BREW = 'for p in llvm/bin/clang lld/bin/wasm-ld; do mkdir -p "$HOMEBREW_PREFIX/opt/${p%/*}"; : > "$HOMEBREW_PREFIX/opt/$p"; chmod +x "$HOMEBREW_PREFIX/opt/$p"; done'
const INSTALLER = `echo "installer $*" >> "$LOG"; mkdir -p "$HOME/.blood/toolchains/v${version}"; : > "$HOME/.blood/toolchains/v${version}/blood"; chmod +x "$HOME/.blood/toolchains/v${version}/blood"`

/** A new computer. `programs` replaces a false program, and `undefined` takes it away. The links keep the Node and the clang of this computer out of the test. */
function computer(t, programs = {}, tools = []) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-setup-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const file = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text) }
  const program = (path, text) => { if (text === undefined) return; file(path, `#!/bin/sh\n${text}\n`); chmodSync(join(dir, path), 0o755) }
  const all = {
    uname: 'echo Darwin arm64', node: 'echo 24', brew: `echo "brew $*" >> "$LOG"\n${BREW}`,
    curl: `echo "curl $*" >> "$LOG"\ncat > "$4" <<'END'\n${INSTALLER}\nEND`, npm: 'echo "npm $*" >> "$LOG"; mkdir -p node_modules; sleep 0.02; : > node_modules/.package-lock.json', ...programs,
  }
  mkdirSync(join(dir, 'links'))
  for (const name of ['sh', 'cat', 'chmod', 'cut', 'dirname', 'mkdir', 'mktemp', 'rm', 'sed', 'sleep']) symlinkSync(['/bin', '/usr/bin'].map((d) => join(d, name)).find(existsSync), join(dir, 'links', name))
  for (const name of tools) symlinkSync(process.env.PATH.split(':').map((d) => join(d, name)).find(existsSync), join(dir, 'links', name))
  for (const [name, text] of Object.entries(all)) program(name === 'brew' ? 'brew/bin/brew' : `bin/${name}`, text)
  for (const path of ['tools/setup', 'tools/lib/help.sh', 'tools/lib/os.sh', 'tools/lib/blood.sh', 'tools/lib/official.sh', 'workspace.blood', 'package-lock.json']) cpSync(join(root, path), join(dir, 'clone', path), { recursive: true })
  const env = { HOME: join(dir, 'home'), LOG: join(dir, 'log'), HOMEBREW_PREFIX: join(dir, 'brew'), TMPDIR: dir, PATH: `${join(dir, 'bin')}:${join(dir, 'links')}` }
  return {
    program, file, env,
    clone: join(dir, 'clone'),
    setup: (...args) => { const { status, stdout, stderr } = spawnSync(join(env.CHECKOUT ?? join(dir, 'clone'), 'tools/setup'), args, { env, encoding: 'utf8' }); return { status, stdout, stderr } },
    log: () => existsSync(env.LOG) ? readFileSync(env.LOG, 'utf8').trim().split('\n').map((l) => l.replace(/-o .*/, '-o FILE')) : [],
  }
}

test('setup names all that is missing with its size, installs it, and does nothing the second time', (t) => {
  const c = computer(t)
  const look = c.setup('--look')
  assert.equal(look.status, 0)
  assert.match(look.stdout, /LLVM and lld from Homebrew: .*450 MB[^]*Blood [\d.]+ .*240 MB[^]*playwright-core/)
  assert.deepEqual(c.log(), [])
  const first = c.setup()
  assert.equal(first.status, 0, first.stderr)
  const did = ['brew install llvm lld', 'curl -fsSL https://blood-lang.org/install.sh -o FILE', `installer --version ${version}`, 'npm ci --no-audit --no-fund --no-update-notifier']
  assert.deepEqual(c.log(), did)
  const second = c.setup()
  assert.deepEqual([second.status, second.stdout.includes('missing')], [0, false])
  assert.deepEqual(c.log(), did)
})

test('setup keeps another version of Blood as the default', (t) => {
  const c = computer(t)
  c.program('home/.blood/bin/blood', 'echo old')
  assert.equal(c.setup().status, 0)
  assert.ok(c.log().includes(`installer --version ${version} --no-default`))
})

test('setup stops with a clear line, and before it installs a thing', (t) => {
  for (const [programs, says] of [
    [{ uname: 'echo Darwin x86_64' }, /Apple silicon and on Linux.*Darwin x86_64/],
    [{ node: undefined }, /Node is missing.*nodejs\.org/],
    [{ node: 'echo 20' }, /Node 20 is too old.*24/],
    [{ npm: undefined }, /npm is missing/],
    [{ brew: undefined }, /Homebrew is missing.*brew\.sh/],
  ]) {
    const c = computer(t, programs), { status, stderr } = c.setup()
    assert.equal(status, 1)
    assert.match(stderr, says)
    assert.deepEqual(c.log(), [])
  }
})

/** A Linux computer with the programs that setup needs. */
function linux(t, programs) {
  const clang = (version, linker) => `case $1 in -dumpversion) echo ${version} ;; *) echo ${linker} ;; esac`
  return computer(t, { uname: 'echo Linux aarch64', brew: undefined, clang: clang('19.1.7', 'wasm-ld'), 'wasm-ld': '', perl: '', lsof: '', ps: '', flock: '', 'apt-get': '', ...programs(clang) })
}

test('clang 17 is enough on Linux without ARM, and a Mac with an older Apple clang gets a line', (t) => {
  assert.match(linux(t, (clang) => ({ uname: 'echo Linux x86_64', clang: clang('17.0.6', 'wasm-ld') })).setup().stdout, /ready/)
  const mac = (version) => computer(t, { clang: `echo ${version}` }).setup().stdout
  assert.match(mac('16.0.0'), /Apple clang is version 16\.[^]*ready/)
  assert.doesNotMatch(mac('21.0.0'), /Apple clang/)
})

test('setup on Linux gets Blood and the package, and no clang', (t) => {
  const c = linux(t, () => ({})), first = c.setup()
  assert.equal(first.status, 0, first.stderr)
  assert.doesNotMatch(first.stdout, /Homebrew/)
  assert.deepEqual(c.log().map((l) => l.split(' ')[0]), ['curl', 'installer', 'npm'])
  assert.match(c.setup().stdout, /^(Google Chrome.*\n)?ready/)
})

test('setup on Linux gives the command for the packages that are missing, and installs nothing', (t) => {
  for (const [programs, says] of [
    [() => ({ clang: undefined }), /wasm-ld is missing\.\nRun: sudo apt-get install clang lld/],
    [(clang) => ({ clang: clang('14.0.0', 'wasm-ld') }), /your clang is 14\.0\.0/],
    [(clang) => ({ clang: clang('17.0.6', 'wasm-ld') }), /clang 18 or later[^]*your clang is 17\.0\.6[^]*older than 18/],
    [(clang) => ({ clang: clang('19.1.7', 'wasm-ld-none') }), /wasm-ld is missing/],
    [() => ({ flock: undefined, 'apt-get': undefined, dnf: '' }), /missing: flock\.\nRun: sudo dnf install/],
    [() => ({ clang: undefined, 'apt-get': undefined, pacman: '' }), /Run: sudo pacman -S/],
  ]) {
    const c = linux(t, programs), { status, stderr } = c.setup()
    assert.equal(status, 1)
    assert.match(stderr, says)
    assert.deepEqual(c.log(), [])
  }
  assert.match(linux(t, (clang) => ({ 'clang-19': clang('19.1.7', 'wasm-ld'), clang: clang('14.0.0', 'none') })).setup().stdout, /ready/)
})

test('setup stops when an installer fails, and does not go on to the next one', (t) => {
  const brew = computer(t, { brew: 'echo "brew $*" >> "$LOG"; exit 1' }), a = brew.setup()
  assert.equal(a.status, 1)
  assert.match(a.stderr, /Homebrew could not install LLVM/)
  assert.deepEqual(brew.log(), ['brew install llvm lld'])
  const net = computer(t, { curl: 'exit 6' }), b = net.setup()
  assert.equal(b.status, 1)
  assert.match(b.stderr, /cannot get the installer of Blood/)
})

test('setup brings your own rules to a second worktree, says so, and never changes a file that is there', (t) => {
  const c = computer(t, {}, ['git', 'cp', 'cmp']), tree = c.clone + '/../tree'
  const git = (...args) => { const r = spawnSync('git', ['-C', c.clone, '-c', 'user.name=t', '-c', 'user.email=t', ...args], { env: { ...c.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  c.file('clone/.gitignore', 'AGENTS.local.md\nCLAUDE.local.md\nnode_modules/\n')
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'one'); git('worktree', 'add', '-q', tree)
  c.file('clone/AGENTS.local.md', 'mine')
  assert.doesNotMatch(c.setup().stdout, /local\.md/) // The main checkout has nothing to bring.
  c.env.CHECKOUT = tree
  const mine = join(tree, 'AGENTS.local.md'), look = c.setup('--look')
  assert.match(look.stdout, /AGENTS\.local\.md of the main checkout is not here/)
  assert.equal(existsSync(mine), false)
  const first = c.setup()
  assert.match(first.stdout, /AGENTS\.local\.md: copied from the main checkout/)
  assert.doesNotMatch(first.stdout, /CLAUDE/) // There is none.
  assert.deepEqual([first.status, readFileSync(mine, 'utf8')], [0, 'mine'])
  assert.doesNotMatch(c.setup().stdout, /local\.md/)
  writeFileSync(mine, 'other')
  assert.match(c.setup().stdout, /AGENTS\.local\.md is not the same as in the main checkout/)
  assert.equal(readFileSync(mine, 'utf8'), 'other')
  // A link to nothing is a file of the person too: a copy would write through it.
  rmSync(mine); symlinkSync(join(tree, 'gone'), mine)
  assert.match(c.setup().stdout, /is not the same/)
  assert.equal(existsSync(join(tree, 'gone')), false)
  // The main checkout keeps the file in Git, and this worktree is older: it gets the file with a merge, not from setup.
  rmSync(mine)
  c.file('clone/.gitignore', 'node_modules/\n')
  git('add', '-A'); git('commit', '-qm', 'two')
  assert.doesNotMatch(c.setup().stdout, /local\.md/)
  // Now this worktree has it in Git too. It stays away when a person deleted it.
  git('-C', tree, 'reset', '-q', '--hard', git('rev-parse', 'HEAD'))
  assert.equal(readFileSync(mine, 'utf8'), 'mine')
  rmSync(mine)
  const last = c.setup()
  assert.doesNotMatch(last.stdout, /local\.md/)
  assert.deepEqual([last.status, existsSync(mine)], [0, false])
})
