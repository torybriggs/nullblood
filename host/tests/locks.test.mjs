// Where the locks of the tools are: each account has its own, and the git config of a repository can name others.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const tools = fileURLToPath(new URL('../../tools', import.meta.url))

test('the locks are neutral, a setting moves them, and two holders of one path wait for each other', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-locks-')), repo = join(dir, 'repo'), log = join(dir, 'log'), jobs = []
  t.after(() => { for (const job of jobs) try { process.kill(-job.pid, 'SIGKILL') } catch {} rmSync(dir, { recursive: true, force: true }) })
  mkdirSync(join(repo, 'tools'), { recursive: true })
  for (const name of ['gpu', 'lib']) cpSync(join(tools, name), join(repo, 'tools', name), { recursive: true })
  const env = { ...process.env, TOOL_SELF: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', QUIET_WAIT: '0', MAC_HEAT: '/dev/null', ICHOR_HEAT: '/dev/null', ICHOR_QUIET: join(dir, 'quiet'), ICHOR_PROOF: join(dir, 'proof') }
  // A hook of git gives its own repository to its children.
  for (const name of Object.keys(env)) if (/^GPU_|^ICHOR_GPU|^GIT_(?!CONFIG_)/.test(name)) delete env[name]
  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: repo, env }).status, 0)
  const where = (cwd = repo, own = join(repo, 'tools/any')) => {
    const sh = spawnSync('sh', ['-euc', `. "${repo}/tools/lib/os.sh"; echo $(lock_path gpu.lock) $(lock_path cpu)`, own], { cwd, env, encoding: 'utf8' }).stdout.trim()
    const node = spawnSync(process.execPath, ['--input-type=module', '-e', `const { gpuLock, lockPath } = await import('${pathToFileURL(join(repo, 'tools/lib/os.mjs'))}'); console.log(gpuLock(), lockPath('cpu'))`], { cwd: dir, env, encoding: 'utf8' }).stdout.trim()
    assert.equal(node, sh)
    return sh.split(' ')
  }
  const start = `/tmp/nullblood-${userInfo().uid}-`, shared = join(dir, 'shared.lock')
  assert.deepEqual(where(), [start + 'gpu.lock', start + 'cpu']) // No repository: a copy from a zip file.
  git('init', '-q')
  assert.deepEqual(where(), [start + 'gpu.lock', start + 'cpu'])
  git('config', 'nullblood.locks', join(dir, 'our-'))
  assert.deepEqual(where(), [join(dir, 'our-gpu.lock'), join(dir, 'our-cpu')])
  git('config', 'nullblood.gpuLock', shared)
  assert.deepEqual(where(), [shared, join(dir, 'our-cpu')])
  assert.deepEqual(where(repo, '../gone/tool'), [shared, join(dir, 'our-cpu')])

  // One holder finds the path in the setting. The other one gets it from outside, as an older worktree or another project does.
  const hold = (name, more) => {
    const job = spawn(join(repo, 'tools/gpu'), ['sh', '-c', `echo "+${name}" >> "${log}"; sleep 0.5; echo "-${name}" >> "${log}"`], { cwd: repo, env: { ...env, GPU_TREE: name, ...more }, stdio: 'ignore', detached: true })
    jobs.push(job)
    return new Promise((done) => job.on('exit', done))
  }
  const both = [hold('setting'), hold('outside', { GPU_LOCK: shared })]
  assert.deepEqual(await Promise.all(both), [0, 0])
  const lines = readFileSync(log, 'utf8').trim().split('\n')
  assert.equal(lines.length, 4)
  assert.deepEqual([lines[1], lines[3]], [lines[0].replace('+', '-'), lines[2].replace('+', '-')], lines.join(' '))
  assert.ok(existsSync(shared + '.queue'), 'the setting names the lock that was used')
})
