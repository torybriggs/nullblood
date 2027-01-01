// `tools/cpu`: a limit for the processor jobs of all checkouts, and each checkout gets its turn.
import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { halfway, pause, slow, until } from './lib/wait.mjs'

for (const name of ['ICHOR_QUIET', 'ICHOR_PROOF', 'ICHOR_HEAT', 'MAC_HEAT']) process.env[name] = '/dev/null' // These tests run in a proof, beside a quiet window, and on a warm computer.
Object.assign(process.env, { DISK_FREE: '1000', MAC_FREE: '80', MAC_SWAP: '0', MAC_BUSY: '9' }) // Also on a full computer.
const cpu = fileURLToPath(new URL('../../tools/cpu', import.meta.url))

function machine(t, more = { CPU_COUNT: '1' }, dir = mkdtempSync(join(tmpdir(), 'nullblood-cpu-'))) {
  const log = join(dir, 'log'), jobs = []
  t.after(() => { for (const { child } of jobs) try { process.kill(-child.pid, 'SIGKILL') } catch {} rmSync(dir, { recursive: true, force: true }) })
  const { ICHOR_CPU, CPU_COUNT, ...clean } = process.env // A proof sets both.
  const env = { ...clean, CPU_SLOTS: join(dir, 'slots'), TOOL_SELF: '1', ...more }
  for (const name of ['ICHOR_QUIET', 'ICHOR_PROOF']) if (name in more) env[name] = join(dir, more[name].toLowerCase())
  const lines = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  // A job with the name `new-…` has no place yet: on a full Mac that takes seconds, and the jobs behind it could start before it.
  const queue = () => existsSync(join(dir, 'slots.queue')) ? readdirSync(join(dir, 'slots.queue')).filter((f) => /^\d/.test(f)).sort() : []
  /** How many jobs of its checkout are before a job that waits, or undefined. */
  const place = (pid) => queue().filter((f) => f.endsWith(`-${pid}`)).map((f) => Number(f.split('-')[0]))[0]
  const go = join(dir, 'go')
  /** Starts a job of a checkout, and waits until it is in the queue or runs. It runs until `free()` or `free(name)`, so a slow computer does not change the order. */
  const job = async (from, name) => {
    mkdirSync(join(dir, from), { recursive: true })
    const child = spawn(cpu, ['sh', '-c', `echo +${name} >> ${log}; until [ -e ${go} ] || [ -e ${go}-${name} ]; do sleep 0.05; done; echo -${name} >> ${log}`], { cwd: join(dir, from), env, stdio: 'ignore', detached: true })
    jobs.push({ child, done: new Promise((done) => child.on('exit', done)) })
    await until(() => lines().includes('+' + name) || (jobs.length > 1 && place(child.pid) !== undefined)) // The first job runs before the second one asks.
    return child
  }
  return { dir, job, lines, queue, place, free: (...names) => { for (const file of names.length ? names.map((n) => `${go}-${n}`) : [go]) writeFileSync(file, '') }, end: () => Promise.all(jobs.map((j) => j.done)) }
}
/** The names in the order of their start. No job started before the end of the one before it. */
function order(lines) {
  for (let i = 0; i < lines.length; i += 2) assert.equal(lines[i + 1], '-' + lines[i].slice(1))
  return lines.filter((l) => l[0] === '+').map((l) => l.slice(1))
}

describe('tools/cpu', { concurrency: 7 }, () => {
test('a computer so slow that one look at the queue takes 2 s starts a job too', async (t) => {
  const { dir, job, lines, free, end } = machine(t, { CPU_COUNT: '1', PATH: slow(t) })
  free()
  await job('one', 'a')
  await end()
  assert.deepEqual(lines(), ['+a', '-a'])
  assert.deepEqual(readdirSync(join(dir, 'slots.queue')), [])
})
test('a job that takes a slot while the last one still frees it causes no error', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-cpu-')), { path, met } = halfway(t, join(dir, 'slots/1'))
  const { job, lines, free, end } = machine(t, { CPU_COUNT: '1', PATH: path }, dir)
  await job('one', 'a'); await job('two', 'b')
  free('a'); await met(); free('b')
  assert.deepEqual(await end(), [0, 0])
  assert.deepEqual(order(lines()), ['a', 'b'])
  assert.deepEqual([...readdirSync(join(dir, 'slots')), ...readdirSync(join(dir, 'slots.queue'))], [])
})
test('a job that a signal stops before it has a slot says so', async (t) => {
  const { dir, job, queue, free, end } = machine(t)
  await job('one', 'a')
  const child = spawn(cpu, ['echo', 'ran'], { cwd: dir, env: { ...process.env, CPU_SLOTS: join(dir, 'slots'), CPU_COUNT: '1', TOOL_SELF: '1', ICHOR_CPU: '' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let text = ''
  for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (d) => { text += d })
  const over = new Promise((done) => child.on('close', done))
  await until(() => queue().length === 1)
  child.kill('SIGTERM')
  assert.equal(await over, 143)
  assert.match(text, /^tools\/cpu: stopped after \d+ s, before this job had a processor slot\. It did not run\./)
  free(); await end()
})
test('on Linux a swap in compressed memory is no sign of little memory, and a swap on the disk is', (t) => {
  const { dir } = machine(t), lib = join(cpu, '../lib'), swaps = join(dir, 'swaps')
  mkdirSync(join(dir, 'bin')); writeFileSync(join(dir, 'bin/uname'), '#!/bin/sh\necho Linux\n', { mode: 0o755 })
  const tight = (free, ...lines) => {
    writeFileSync(swaps, ['Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority', ...lines].join('\n') + '\n')
    const { status, stdout, stderr } = spawnSync('sh', ['-c', `. "${lib}/os.sh"; . "${lib}/memory.sh"; if tight; then echo yes; else echo no; fi`],
      { encoding: 'utf8', env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, SWAPS: swaps, MAC_FREE: free, MAC_SWAP: '' } })
    assert.equal(status, 0, stderr)
    return stdout.trim()
  }
  const zram = '/dev/zram0                              partition\t16777212\t9437184\t\t100', disk = '/dev/nvme0n1p3                          partition\t16777212\t5242880\t\t-2'
  assert.equal(tight('60', zram), 'no')
  assert.equal(tight('60', zram, disk), 'yes')
  assert.equal(tight('60'), 'no')
  assert.equal(tight('30', zram), 'yes')
})
test('two jobs while a proof runs, and none starts in a quiet window that has no proof', async (t) => {
  const { dir, job, lines, free, end } = machine(t, { MAC_FREE: '80', MAC_SWAP: '0', MAC_BUSY: '9', ICHOR_QUIET: 'QUIET', ICHOR_PROOF: 'PROOF' })
  const soon = Math.round(Date.now() / 1000) + 600, mark = (name, text) => writeFileSync(join(dir, name), text + '\n')
  mark('proof', `${soon} ${process.pid}`); mark('quiet', `${soon} ${process.pid}`) // The window waits for the end of the proof.
  await job('one', 'a'); await job('one', 'b'); await job('one', 'c')
  await until(() => lines().length === 2)
  await pause(1500)
  assert.deepEqual(lines().sort(), ['+a', '+b'])
  mark('proof', `${soon} 999999`) // The proof is gone, so the third place is free, but the window holds it.
  await pause(3000)
  assert.equal(lines().length, 2)
  mark('quiet', `${soon} 999999`) // A dead owner holds no window.
  await until(() => lines().includes('+c'))
  free(); await end()
})
test('no job starts on a hot computer. It says so at once, it starts a while after the heat, and the job that runs goes on', async (t) => {
  const { dir, job, lines, free, end } = machine(t, { CPU_COUNT: '2' })
  const heat = join(dir, 'heat'), says = (level) => writeFileSync(heat, `${level}\n`)
  await job('one', 'a')
  says(2)
  let text = ''
  const child = spawn(cpu, ['sh', '-c', `date +%s > ${join(dir, 'began')}; echo +b >> ${join(dir, 'log')}`], { cwd: dir, env: { ...process.env, CPU_SLOTS: join(dir, 'slots'), CPU_COUNT: '2', TOOL_SELF: '1', MAC_HEAT: heat, ICHOR_HEAT: join(dir, 'hot'), HEAT_WAIT: '4', ICHOR_CPU: '' }, stdio: ['ignore', 'ignore', 'pipe'] })
  t.after(() => child.kill('SIGKILL'))
  child.stderr.on('data', (d) => { text += d })
  const over = new Promise((done) => child.on('exit', done))
  await until(() => text.includes('is hot'))
  await pause(3000)
  assert.deepEqual(lines(), ['+a'])
  assert.equal(text.match(/is hot/g).length, 1)
  says(1)
  await until(() => lines().includes('+b'))
  const time = (name) => Number(readFileSync(join(dir, name), 'utf8'))
  assert.ok(time('began') - time('hot') >= 4, 'the first cool moment is not the end')
  assert.equal(await over, 0)
  free(); await end()
  assert.deepEqual(lines(), ['+a', '+b', '-a'])
})
test('a computer with no answer about its heat is not hot', (t) => {
  const { dir } = machine(t)
  for (const answer of ['', 'com.apple.system.thermalpressurelevel', '1']) {
    writeFileSync(join(dir, 'heat'), answer)
    const { stdout, stderr } = spawnSync(cpu, ['echo', 'ran'], { cwd: dir, encoding: 'utf8', timeout: 60_000, env: { ...process.env, CPU_SLOTS: join(dir, 'slots'), CPU_COUNT: '1', TOOL_SELF: '1', ICHOR_CPU: '', MAC_HEAT: join(dir, 'heat') } })
    assert.equal(stdout, 'ran\n', stderr)
  }
})
test('a failed question about the heat gives no level', (t) => {
  const { dir } = machine(t), os = fileURLToPath(new URL('../../tools/lib/os.sh', import.meta.url))
  const level = (says) => {
    writeFileSync(join(dir, 'notifyutil'), `#!/bin/sh\necho '${says}'\n`, { mode: 0o755 })
    return spawnSync('sh', ['-euc', `. "${os}"; heat_level`], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } }).stdout.trim()
  }
  assert.equal(level('com.apple.system.thermalpressurelevel: Failed with code 9'), '')
  assert.equal(level('Failed with code 9'), '')
  assert.equal(level('com.apple.system.thermalpressurelevel 2'), process.platform === 'darwin' ? '2' : '')
})
test('a full disk stops a new job with the reason, and the limit is a value of git', (t) => {
  const { dir } = machine(t)
  const run = (free, limit) => spawnSync(cpu, ['echo', 'ran'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CPU_SLOTS: join(dir, 'slots'), CPU_COUNT: '1', TOOL_SELF: '1', ICHOR_CPU: '', DISK_WAIT: '1', DISK_FREE: free,
    ...(limit && { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'nullblood.freeDisk', GIT_CONFIG_VALUE_0: limit }) } })
  const stopped = run('39', '40')
  assert.deepEqual([stopped.status, stopped.stdout], [1, ''])
  assert.match(stopped.stderr, /^The disk has 39 GB free, and a heavy job needs 40 GB\. Make space with `tools\/clean`.*\nSTOP: /)
  assert.deepEqual(readdirSync(join(dir, 'slots.queue')), []) // It leaves no ticket for the jobs behind it.
  assert.equal(run('40', '40').stdout, 'ran\n')
  assert.equal(run('4', 'much').status, 1) // A wrong limit is the usual one: 5 GB.
  assert.equal(run('5', 'much').stdout, 'ran\n')
})
test('a job that the disk stops waits behind no other job, and it holds no other job', async (t) => {
  const { dir, job, lines, free, end } = machine(t)
  await job('one', 'a')
  const heat = join(dir, 'heat')
  writeFileSync(heat, '3\n')
  const env = { ...process.env, CPU_SLOTS: join(dir, 'slots'), CPU_COUNT: '1', TOOL_SELF: '1', ICHOR_CPU: '' }
  // Also on a hot computer, and behind a job that runs.
  const stopped = spawnSync(cpu, ['echo', 'ran'], { cwd: dir, encoding: 'utf8', env: { ...env, DISK_FREE: '4', DISK_WAIT: '1', MAC_HEAT: heat } })
  assert.deepEqual([stopped.status, stopped.stdout], [1, ''])
  const child = spawn(cpu, ['true'], { cwd: dir, env: { ...env, DISK_FREE: '4', DISK_WAIT: '600' }, stdio: ['ignore', 'ignore', 'pipe'] })
  t.after(() => child.kill('SIGKILL'))
  await new Promise((go) => child.stderr.once('data', go))
  await job('two', 'b')
  free()
  await until(() => lines().includes('-b'))
  assert.equal(child.exitCode, null)
  await end()
})
test('--list shows who runs and who waits, with the folder and the command', async (t) => {
  const { dir, job, free, end } = machine(t)
  const a = await job('one', 'a'), b = await job('two', 'b')
  const list = () => spawnSync(cpu, ['--list'], { env: { ...process.env, CPU_SLOTS: join(dir, 'slots'), TOOL_SELF: '1' }, encoding: 'utf8' }).stdout.trim().split('\n')
  const lines = list()
  assert.equal(lines.length, 4)
  assert.match(lines[0], new RegExp(`^runs .* ${a.pid}  \\S*/one$`)); assert.match(lines[1], /^ +sh -c echo \+a/)
  assert.match(lines[2], new RegExp(`^waits .* ${b.pid}  \\S*/two$`)); assert.match(lines[3], /^ +sh -c echo \+b/)
  free(); await end()
  assert.deepEqual(list(), ['No job runs or waits.'])
})
test('one job at a time, and a checkout with many jobs does not stop another one', async (t) => {
  const { dir, job, lines, queue, free, end } = machine(t)
  await job('many', 'a')
  const b = await job('many', 'b'), c = await job('many', 'c'), dead = await job('many', 'dead')
  process.kill(dead.pid, 'SIGKILL')
  const x = await job('one', 'x')
  assert.deepEqual(queue().map((f) => Number(f.split('-').at(-1))), [x, b, c, dead].map((p) => p.pid)) // The last one is first.
  free()
  await end()
  assert.deepEqual(order(lines()).toSorted(), ['a', 'b', 'c', 'x'])
  assert.deepEqual(readdirSync(join(dir, 'slots')), [])
})

test('the second job of a checkout moves up when the first one ends, also when others come', async (t) => {
  const { job, lines, place, free, end } = machine(t)
  await job('two', 'a')
  const b = await job('two', 'b')
  for (const name of ['x1', 'x2', 'x3']) await job('other' + name, name)
  assert.equal(place(b.pid), 1)
  free('a')
  await until(() => lines().length === 3) // `b` or `x1` runs now.
  await until(() => !place(b.pid))
  free()
  await end()
  const all = order(lines())
  assert.ok(all.indexOf('b') <= 2, all.join(' '))
})

test('a checkout in the file `last` goes behind all others', async (t) => {
  const { dir, job, lines, free, end } = machine(t)
  mkdirSync(join(dir, 'trial'))
  writeFileSync(join(dir, 'slots.last'), realpathSync(join(dir, 'trial')) + '\n')
  await job('one', 'a')
  await job('trial', 'late')
  await job('two', 'b'); await job('two', 'c')
  free()
  await end()
  assert.equal(order(lines()).at(-1), 'late', lines().join(' '))
})

for (const [name, more, most] of [
  ['three jobs run together', {}, 3],
  ['two jobs while the processor is in use', { MAC_BUSY: '86' }, 2],
  ['two jobs while less than 40 % of the memory is free', { MAC_FREE: '39' }, 2],
  ['two jobs while the swap is large', { MAC_SWAP: '4.1' }, 2],
]) test(name, async (t) => {
  const calm = { MAC_FREE: '80', MAC_SWAP: '0', MAC_BUSY: '9' }
  const { job, lines, free, end } = machine(t, { ...calm, ...more })
  for (const name of 'abcde') await job(name, name)
  await until(() => lines().length >= most)
  await pause(1500) // One more job would start in this time.
  free()
  await end()
  let now = 0, seen = 0
  for (const line of lines()) { now += line[0] === '+' ? 1 : -1; seen = Math.max(seen, now) }
  assert.equal(seen, most)
})
})

test('the number of jobs and of browsers', (t) => {
  const lib = fileURLToPath(new URL('../../tools/lib', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'nullblood-room-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const room = (free, swap, busy) => spawnSync('sh', ['-eu', '-c', `. "${lib}/os.sh"; . "${lib}/memory.sh"; echo $(jobs_now "${dir}/busy") $(browsers)`], { encoding: 'utf8', env: { ...process.env, MAC_FREE: free, MAC_SWAP: swap, MAC_BUSY: busy } }).stdout.trim()
  assert.deepEqual([room('80', '1', '9'), room('39', '1', '9'), room('80', '4.1', '9')], ['3 3', '2 1', '2 1'])
  // Full above 85 %, and free again only below 75 %.
  assert.deepEqual(['85', '86', '80', '75', '74', '80'].map((busy) => room('80', '1', busy)), ['3 3', '2 3', '2 3', '2 3', '3 3', '3 3'])
})

test('our jobs give way to other programs: 10, and 5 in a proof', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-nice-')), gpu = fileURLToPath(new URL('../../tools/gpu', import.meta.url))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { ICHOR_CPU, ICHOR_GPU_PID, ...env } = process.env
  // A gate inside a proof is polite already, so each case starts from the number of this process.
  const now = Number(spawnSync('ps', ['-o', 'nice=', '-p', String(process.pid)], { encoding: 'utf8' }).stdout)
  const nice = (more, ...tool) => Number(spawnSync('nice', ['-n', String(more), ...tool, 'sh', '-c', 'ps -o nice= -p $$'], { encoding: 'utf8',
    env: { ...env, TOOL_SELF: '1', CPU_SLOTS: join(dir, 'slots'), GPU_LOCK: join(dir, 'gpu') } }).stdout)
  const first = now || 10
  assert.deepEqual([nice(0, cpu), nice(0, gpu, '--share'), nice(0, gpu), nice(5, cpu)], [first, first, first, now + 5])
})

test('many jobs that ask for the use of the processor at the same moment all get an answer', (t) => {
  const lib = fileURLToPath(new URL('../../tools/lib', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'nullblood-many-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { MAC_BUSY, ...env } = process.env
  // The time of the last question goes away again and again, so that all of them write it.
  const ask = `. "${lib}/os.sh"; . "${lib}/memory.sh"; look() { :; }; for i in $(seq 60); do rm -f "${dir}/busy.asked"; jobs_now "${dir}/busy" > /dev/null || exit 1; done`
  const r = spawnSync('sh', ['-c', `for j in 1 2 3 4 5 6; do sh -euc '${ask}' & all="$all $!"; done; for p in $all; do wait $p || echo failed; done`], { encoding: 'utf8', env: { ...env, all: '', MAC_FREE: '80', MAC_SWAP: '0' } })
  assert.equal(r.stdout + r.stderr, '')
})

test('a build with a store that is not empty is fast: three at the same time, and the first build of a game waits for a slot', async (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'nullblood-build-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const repo = join(home, 'repo'), log = join(home, 'log'), db = join(home, 'db')
  const store = join(home, '.cache/ichor/build', createHash('sha1').update(repo + '\n1.2.3\n').digest('hex').slice(0, 12))
  for (const dir of [join(repo, 'tools'), join(home, 'bin'), join(store, 'old/x'), join(store, 'empty'), join(db, 'x')]) mkdirSync(dir, { recursive: true })
  const body = `#!/bin/sh\necho "+$2" >> ${log}\nwhile [ ! -e ${home}/free ]; do sleep 0.1; done\necho "-$2" >> ${log}\n`
  writeFileSync(join(repo, 'workspace.blood'), 'Workspace {\n    toolchain: "1.2.3"\n}\n')
  writeFileSync(join(repo, 'tools/build'), body, { mode: 0o755 })
  writeFileSync(join(home, 'bin/blood'), body, { mode: 0o755 })
  const { ICHOR_CPU, CPU_COUNT, BLOOD_DB, ...rest } = process.env
  const env = { ...rest, HOME: home, PATH: `${home}/bin:${process.env.PATH}`, TOOL_SELF: '1', CPU_SLOTS: join(home, 'slots'), CPU_FAST: join(home, 'fast'), MAC_FREE: '80', MAC_SWAP: '0', MAC_BUSY: '9' }
  const started = []
  t.after(() => { for (const p of started) try { process.kill(-p.pid, 'SIGKILL') } catch {} })
  const run = (more, ...args) => { const p = spawn(cpu, args, { cwd: repo, env: { ...env, ...more }, stdio: 'ignore', detached: true }); started.push(p); return new Promise((done) => p.on('exit', done)) }
  const held = (dir) => existsSync(join(home, dir)) ? readdirSync(join(home, dir)).filter((n) => existsSync(join(home, dir, n, 'pid'))).length : 0
  const all = [run({}, 'tools/build', 'old', 'a'), run({}, join(repo, 'tools/build'), 'old', 'b'), run({ BLOOD_DB: db }, 'blood', 'build', 'c')]
  await until(() => held('fast') === 3)
  all.push(run({}, 'tools/build', 'old', 'd'))
  all.push(run({}, 'tools/build', 'new', 'e'), run({}, 'tools/build', 'empty', 'f'), run({}, 'blood', 'build', 'g'))
  await until(() => held('slots') === 3 && existsSync(log) && readFileSync(log, 'utf8').trim().split('\n').length === 6)
  await pause(1200) // The fourth fast build would start in this time.
  assert.equal(readFileSync(log, 'utf8').includes('+d'), false)
  assert.equal(held('fast'), 3)
  writeFileSync(join(home, 'free'), '')
  assert.deepEqual(await Promise.all(all), all.map(() => 0))
  assert.ok(readFileSync(log, 'utf8').includes('-d'))
})

test('ffmpeg takes a slot of the fast builds, with two threads, and its words stay as they are', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'nullblood-film-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  mkdirSync(join(home, 'bin'))
  writeFileSync(join(home, 'bin/ffmpeg'), `#!/bin/sh\nls -d "$HOME"/*/1\nprintf '%s|' "$@"\n`, { mode: 0o755 })
  const { ICHOR_CPU, CPU_COUNT, BLOOD_DB, ...rest } = process.env
  const run = (more) => spawnSync(cpu, ['ffmpeg', '-i', 'a b.mp4', '-vf', 'crop=iw*0.7:ih,tile=6x4', '$x.jpg'], { encoding: 'utf8',
    env: { ...rest, HOME: home, PATH: `${home}/bin:${process.env.PATH}`, TOOL_SELF: '1', CPU_SLOTS: join(home, 'slots'), CPU_FAST: join(home, 'fast'), MAC_FREE: '80', MAC_SWAP: '0', MAC_BUSY: '9', ...more } }).stdout
  const words = '-threads|2|-filter_threads|2|-filter_complex_threads|2|-i|a b.mp4|-vf|crop=iw*0.7:ih,tile=6x4|-threads|2|$x.jpg|'
  assert.equal(run({}).replaceAll(home, ''), '/fast/1\n' + words)
  assert.equal(run({ MAC_FREE: '39' }).replaceAll(home, ''), '/slots/1\n' + words) // With little memory it waits with the heavy jobs.
})
