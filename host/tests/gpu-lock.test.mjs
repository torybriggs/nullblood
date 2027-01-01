// The order of `tools/gpu` with short jobs on a lock of its own. A job writes the names of the jobs that run with it.
import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { before, halfway, pause, slow, until } from './lib/wait.mjs'

for (const name of ['ICHOR_HEAT', 'MAC_HEAT']) process.env[name] = '/dev/null' // These tests also run on a hot computer.
const gpu = fileURLToPath(new URL('../../tools/gpu', import.meta.url))

function machine(t, more = {}, dir = mkdtempSync(join(tmpdir(), 'nullblood-gpu-'))) {
  const lock = join(dir, 'lock'), log = join(dir, 'log')
  const jobs = []
  // A failed test must not leave a job that waits for a lock that is gone.
  t.after(() => { for (const job of jobs) try { process.kill(-job.pid, 'SIGKILL') } catch {} rmSync(dir, { recursive: true, force: true }) })
  const env = { ...process.env, GPU_LOCK: lock, TOOL_SELF: '1', GPU_SHARE: '6', ICHOR_QUIET: join(dir, 'quiet'), ICHOR_PROOF: join(dir, 'proof'), ICHOR_HEAT: join(dir, 'hot'), QUIET_WAIT: '0', ...more }
  for (const name of ['ICHOR_GPU_PID', 'GPU_QUEUE', 'GPU_FIRST', 'GPU_LIMIT', ...'GPU_PATIENCE' in more ? [] : ['GPU_PATIENCE']]) delete env[name]
  const gate = (name) => join(dir, 'end-' + name)
  // A job ends at once, or it is HELD until the test calls `end(name)`. A time in seconds goes wrong on a busy Mac. A lost job ends after 2 minutes or more.
  const start = (name, how, share, first, tree = name, still = false) => {
    const wait = how === HELD ? `i=0; while [ ! -e ${gate(name)} ] && [ $i -lt 2400 ]; do sleep 0.05; i=$((i+1)); done; ` : ''
    const child = spawn(gpu, [...share ? ['--share'] : [], ...still ? ['--quiet'] : [], 'sh', '-c', `echo "+${name}" >> ${log}; ${wait}echo "-${name}" >> ${log}`], { env: { ...env, GPU_TREE: tree, ...first && { GPU_FIRST: '1' } }, stdio: 'ignore', detached: true })
    jobs.push(child)
    return { child, done: new Promise((done) => child.on('exit', done)) }
  }
  const lines = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  /** A measurement waited so long that it goes before the captures. */
  const hurries = () => until(() => readdirSync(lock + '.queue').some((f) => f.startsWith('0000000000-old')))
  return { dir, lock, lines, hurries, quiet: (name) => start(name, undefined, false, false, name, true), end: (...names) => { for (const name of names) writeFileSync(gate(name), '') }, begun: (name) => until(() => lines().includes('+' + name)), waits: (n) => until(() => readdirSync(lock + '.queue').length === n),
    alone: (name, how, tree) => start(name, how, false, false, tree), first: (name, how) => start(name, how, false, true), capture: (name, how) => start(name, how, true) }
}

const HELD = 'held'
const all = async (jobs) => { for (const { done } of jobs) assert.equal(await done, 0) }

// Each test has a lock of its own, so they run side by side. Each proof of a merge waits for them.
describe('tools/gpu', { concurrency: true }, () => {
test('a computer so slow that one look at the queue takes 2 s starts a job too', async (t) => {
  const { lines, alone } = machine(t, { PATH: slow(t) })
  await all([alone('A')])
  assert.deepEqual(lines(), ['+A', '-A'])
})
test('a job that a signal stops before it has the GPU says so', async (t) => {
  const { dir, lock, begun, waits, alone, end } = machine(t), first = alone('A', HELD)
  await begun('A')
  const { ICHOR_GPU_PID, ...env } = process.env
  const child = spawn(gpu, ['echo', 'ran'], { env: { ...env, GPU_LOCK: lock, GPU_TREE: dir, TOOL_SELF: '1', ICHOR_QUIET: join(dir, 'quiet'), ICHOR_PROOF: join(dir, 'proof') }, stdio: ['ignore', 'pipe', 'pipe'] })
  let text = ''
  for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (d) => { text += d })
  const over = new Promise((done) => child.on('close', done))
  await waits(1)
  child.kill('SIGTERM')
  assert.equal(await over, 143)
  assert.match(text, /tools\/gpu: stopped after \d+ s, before this job had the GPU\. It did not run\./)
  end('A'); await all([first])
})
test('a capture waits only for the measurement that runs, and no job runs together with a measurement', async (t) => {
  const { lock, lines, begun, waits, alone, capture, end } = machine(t)
  const jobs = [alone('A', HELD)]
  await begun('A')
  jobs.push(alone('B')); await waits(1)
  jobs.push(alone('C')); await waits(2)
  jobs.push(capture('x', HELD)); await waits(3)
  jobs.push(capture('y', HELD)); await waits(4)
  const list = spawnSync(gpu, ['--list'], { env: { ...process.env, GPU_LOCK: lock, TOOL_SELF: '1' }, encoding: 'utf8' }).stdout.trim().split('\n').filter((_, i) => i % 2 === 0)
  assert.deepEqual(list.map((l) => l.split(/ {2,}/)[0]), ['runs, alone', 'waits, alone', 'waits, alone', 'waits, capture', 'waits, capture'])
  assert.deepEqual(list.map((l) => Number(l.match(/ (\d+)  .+$/)[1])), jobs.map((j) => j.child.pid))
  assert.deepEqual(list.slice(1, 3).map((l) => l.split(' ').at(-1)), ['B', 'C'])
  end('A')
  await begun('x'); await begun('y')
  end('x', 'y')
  await all(jobs)
  const order = lines()
  assert.deepEqual(order.slice(0, 2), ['+A', '-A'])
  assert.deepEqual(order.slice(2, 4).sort(), ['+x', '+y'], order.join(' '))
  assert.deepEqual(order.slice(6), ['+B', '-B', '+C', '-C'])
  assert.equal(existsSync(lock), false)
  assert.deepEqual(readdirSync(lock + '.queue'), [])
})

test('measurements that ask for quiet share one window, go before the others, and wait for the end of a proof', async (t) => {
  const { dir, lines, begun, waits, alone, quiet, end } = machine(t)
  const window = () => readFileSync(join(dir, 'quiet'), 'utf8').trim().split(' ').map(Number), now = Date.now() / 1000
  writeFileSync(join(dir, 'proof'), `${Math.round(now) + 60} ${process.pid}\n`)
  const jobs = [alone('A', HELD)]
  await begun('A')
  jobs.push(alone('B')); await waits(1)
  jobs.push(quiet('q')); await until(() => existsSync(join(dir, 'quiet'))); await pause(500)
  assert.equal(readdirSync(join(dir, 'lock.queue')).length, 1) // Not in the line while the proof runs, but it has the window already.
  assert.ok(window()[0] > now + 100)
  rmSync(join(dir, 'proof')); await waits(2)
  jobs.push(quiet('r')); await waits(3)
  end('A')
  await all(jobs)
  assert.deepEqual(lines().filter((l) => l[0] === '+'), ['+A', '+q', '+r', '+B'])
  assert.ok(window()[0] <= Date.now() / 1000, 'the last one ends the window')
  const before = readFileSync(join(dir, 'quiet'), 'utf8')
  const last = quiet('s'); await pause(1500)
  assert.equal(readFileSync(join(dir, 'quiet'), 'utf8'), before, 'no new window for 5 minutes')
  assert.ok(!lines().includes('+s'), 'and no measurement without one')
  writeFileSync(join(dir, 'quiet'), `${window()[0] - 300} ${process.pid}\n`)
  await all([last])
  assert.ok(window()[0] > now, 'then a new window')
})

test('a window with too little time left gives no measurement: it waits for the next one', async (t) => {
  const { dir, lines, begun, waits, alone, quiet, end } = machine(t)
  const window = (left) => writeFileSync(join(dir, 'quiet'), `${Math.round(Date.now() / 1000) + left} ${process.pid}\n`)
  window(600)
  const first = alone('A', HELD); await begun('A')
  const last = quiet('q'); await waits(1)
  window(30) // The others took the time.
  end('A'); await all([first]); await pause(1500)
  assert.deepEqual(lines().filter((l) => l[0] === '+'), ['+A'])
  window(-300); await all([last])
  assert.deepEqual(lines().filter((l) => l[0] === '+'), ['+A', '+q'])
})

test('a measurement whose quiet window ended before it did says so', (t) => {
  const { dir, lock } = machine(t)
  const ask = (job) => spawnSync(gpu, ['--quiet', 'sh', '-c', job], { env: { ...process.env, GPU_LOCK: lock, TOOL_SELF: '1', QUIET_WAIT: '0', ICHOR_QUIET: join(dir, 'quiet'), ICHOR_PROOF: join(dir, 'proof'), ICHOR_GPU_PID: '', GPU_TREE: dir }, encoding: 'utf8' })
  assert.doesNotMatch(ask('true').stderr, /window ended/)
  rmSync(join(dir, 'quiet'))
  assert.match(ask(`echo "1 $PPID" > ${join(dir, 'quiet')}`).stderr, /window ended/)
})

test('no job starts on a hot computer, and a measurement on a warm one says that its times do not count', async (t) => {
  const heat = join(mkdtempSync(join(tmpdir(), 'nullblood-heat-')), 'level')
  t.after(() => rmSync(join(heat, '..'), { recursive: true, force: true }))
  writeFileSync(heat, '2\n')
  const { dir, lock, lines, capture } = machine(t, { MAC_HEAT: heat, HEAT_WAIT: '1' })
  const jobs = [capture('x')]
  await until(() => existsSync(lock + '.queue') && readdirSync(lock + '.queue').length === 1)
  await pause(2500)
  assert.deepEqual(lines(), [])
  writeFileSync(heat, '1\n')
  await all(jobs)
  assert.deepEqual(lines(), ['+x', '-x'])
  const { ICHOR_GPU_PID, ...env } = process.env
  const says = (level, ...how) => { writeFileSync(heat, level); return spawnSync(gpu, [...how, 'true'], { encoding: 'utf8', env: { ...env, GPU_LOCK: lock, TOOL_SELF: '1', MAC_HEAT: heat, ICHOR_HEAT: join(dir, 'cold') } }).stderr.includes('do not count') }
  assert.deepEqual([says('1'), says('1', '--share'), says('0'), says('')], [true, false, false, false])
})
test('captures that come one after the other all go before a measurement', async (t) => {
  const { lines, begun, waits, alone, capture, end } = machine(t)
  const jobs = [capture('x', HELD)]
  await begun('x')
  jobs.push(alone('A')); await waits(1)
  jobs.push(capture('y', HELD)); await begun('y')
  end('x'); await jobs[0].done
  const z = capture('z'); await z.done
  end('y')
  await all([...jobs, z])
  assert.deepEqual(lines(), ['+x', '+y', '-x', '+z', '-z', '-y', '+A', '-A'])
})

test('the captures start in the order of their arrival', async (t) => {
  const { lines, begun, waits, alone, capture, end } = machine(t, { GPU_SHARE: '1' })
  const jobs = [alone('A', HELD)], names = ['v', 'w', 'x', 'y']
  await begun('A')
  for (const [i, name] of names.entries()) { jobs.push(capture(name)); await waits(i + 1); await pause(5) }
  end('A')
  await all(jobs)
  assert.deepEqual(lines(), ['A', ...names].flatMap((n) => ['+' + n, '-' + n]))
})

test('not more captures than places run together', async (t) => {
  const { lines, begun, waits, capture, end } = machine(t, { GPU_SHARE: '3' })
  const jobs = ['a', 'b', 'c'].map((name) => capture(name, HELD))
  for (const name of 'abc') await begun(name)
  jobs.push(capture('x')); await waits(1); await pause(500)
  assert.equal(lines().length, 3, lines().join(' '))
  end('b'); await begun('x')
  end('a', 'c')
  await all(jobs)
  assert.equal(lines()[3], '-b', lines().join(' '))
})

test('a killed capture gives its place back while the group runs', async (t) => {
  const { begun, waits, capture, end } = machine(t, { GPU_SHARE: '2' })
  const a = capture('a', HELD)
  await begun('a')
  const killed = capture('b', HELD)
  await begun('b')
  const next = capture('x')
  await waits(1)
  killed.child.kill('SIGKILL')
  await begun('x')
  end('a', 'b')
  await all([next, a])
})

test('GPU_FIRST puts a measurement before the captures that wait', async (t) => {
  const { lines, begun, waits, capture, first, end } = machine(t, { GPU_SHARE: '1' })
  const jobs = [capture('a', HELD)]
  await begun('a')
  jobs.push(capture('x')); await waits(1)
  jobs.push(first('A')); await waits(2)
  end('a')
  await all(jobs)
  assert.deepEqual(lines(), ['+a', '-a', '+A', '-A', '+x', '-x'])
})

for (const kind of ['capture', 'alone']) test(`a job that takes the GPU while the last one (${kind}) still frees it causes no error`, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-gpu-')), { path, met } = halfway(t, join(dir, 'lock'))
  const { lines, begun, waits, first, end, ...more } = machine(t, { PATH: path }, dir)
  const jobs = [more[kind]('a', HELD)]
  await begun('a')
  jobs.push(first('A', HELD)); await waits(1)
  end('a'); await met(); end('A')
  await all(jobs)
  assert.deepEqual(lines(), ['+a', '-a', '+A', '-A'])
  assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith('lock.') && /\d$/.test(f) || f === 'lock'), [])
})

test('a measurement that waited too long goes next, and then the captures that waited have their turn', async (t) => {
  const { lines, begun, waits, hurries, alone, capture, end } = machine(t, { GPU_SHARE: '1', GPU_PATIENCE: '0' })
  const jobs = [capture('x', HELD)]
  await begun('x')
  jobs.push(alone('A', HELD)); await waits(1)
  jobs.push(capture('y', HELD)); await waits(2); await pause(5)
  jobs.push(capture('w', HELD)); await waits(3)
  jobs.push(alone('B')); await waits(4); await hurries()
  end('x'); await begun('A'); await pause(1500)
  end('A'); await begun('y')
  jobs.push(capture('z')); await waits(3); await pause(1000)
  end('y'); await begun('w'); await hurries()
  end('w')
  await all(jobs)
  assert.deepEqual(lines(), ['x', 'A', 'y', 'w', 'B', 'z'].flatMap((n) => ['+' + n, '-' + n]))
})

test('a capture that was the next one lets a measurement go first that waited too long in the same moment', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-gpu-')), { path, there, go } = before(t, join(dir, 'lock.group'))
  const { lines, begun, hurries, alone, capture, end } = machine(t, { GPU_SHARE: '2', GPU_PATIENCE: '0' }, dir)
  const jobs = [capture('w', HELD)]
  await begun('w')
  jobs.push(machine(t, { GPU_SHARE: '2', PATH: path }, dir).capture('z')); await there()
  jobs.push(alone('B')); await hurries()
  go(); await pause(1000)
  end('w')
  await all(jobs)
  assert.deepEqual(lines(), ['w', 'B', 'z'].flatMap((n) => ['+' + n, '-' + n]))
})

test('a second measurement of a worktree does not wait', async (t) => {
  const { lines, begun, waits, alone, end } = machine(t)
  const jobs = [alone('A', HELD, 'one')]
  await begun('A')
  jobs.push(alone('B', undefined, 'one')); await waits(1); await pause(5)
  assert.equal(await alone('C', undefined, 'one').done, 75)
  jobs.push(alone('D', undefined, 'two')); await waits(2)
  end('A')
  await all(jobs)
  assert.deepEqual(lines(), ['A', 'B', 'D'].flatMap((n) => ['+' + n, '-' + n]))
})

test('a killed capture does not give the GPU to a measurement while another capture runs', async (t) => {
  const { lines, begun, waits, alone, capture, end } = machine(t)
  const killed = capture('x', HELD)
  await begun('x')
  const other = capture('y', HELD)
  await begun('y')
  killed.child.kill('SIGKILL')
  const last = alone('A'); await waits(1); await pause(1000)
  assert.ok(!lines().includes('+A'), lines().join(' '))
  end('x', 'y')
  await all([other, last])
  const order = lines()
  assert.ok(order.indexOf('+A') > order.indexOf('-y'), order.join(' '))
})
})
