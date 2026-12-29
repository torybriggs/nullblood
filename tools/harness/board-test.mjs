// Check the selection rules without a GPU or a running phone.
import assert from 'node:assert/strict'
import { latest, summary, pairs, races, show } from './board.mjs'
import { reference } from './phone.mjs'
import { html } from './report.mjs'
import { race } from '../../bench/scenes/race.mjs'
import { scenes } from '../../bench/scenes/index.mjs'
import { rivals } from '../../bench/rivals/paired.mjs'

const cube = scenes(['S3'], 10000)[0]
const result = (p99, n = 600) => ({ status: 'ok', serialMs: { p99, n } })
const runs = [5, 2, 18].map(p99 => ({
  ...cube, ...result(p99), env: { machine: 'test', browser: 'test' }, commit: 'a', time: '1',
  serialReadback: false, timedSerialMs: { p99: 6, n: 600 }, gpuPassMs: { total: { p99: 2, n: 450 } },
  rivals: { Mesh: { status: 'dnf' }, BatchedMesh: result(p99, 50), InstancedMesh: result(1) },
}))
const smoke = [{ ...runs[0], commit: 'b', smoke: true, time: '2' }]
assert.deepEqual(latest([smoke, runs]), runs)
assert.deepEqual(rivals(cube), ['Mesh', 'BatchedMesh', 'InstancedMesh'])
assert.deepEqual(rivals(scenes(['S2'])[0]), [])
assert.deepEqual(rivals(scenes(['S1'])[0]), ['Sprite', 'ParticleContainer'])
assert.equal(scenes([], null, 'final').length, 11)
assert.ok(scenes([], null, 'final').every(c => c.variant !== 'lab' && c.scene !== 'physics'))
assert.deepEqual(scenes([], null, 'labs').map(c => c.game), ['spin', 'lab2d', 'lab3d', 'labpost', 'myriad', 'physics'])
const report = summary(runs, [], [])
const table = pairs(report.groups)[0]
assert.deepEqual(table.rows[0].slice(1, 7), ['5 (600)', '6 (600)', '2 (450)', 'DNF', '5 (50)', '1 (600)'])
assert.match(html(report), /busy machine/)
assert.match(html(summary(smoke, [], [])), /5 \(600\) smoke/)
// A stretch game: its own metrics and the race. An absent one is a row, not a fault.
const herd = scenes(['S8'])[0]
assert.equal(herd.bench, 1)
assert.equal(scenes(['S8'], 100000)[0].bench, 2)
assert.equal(scenes(['S7'])[0].size, 1)
const step = (p50, p99) => ({ p50, p99, max: p99, n: 400 })
const land = [12, 9, 20].map((max) => ({ ...herd, status: 'ok', env: { machine: 'test', browser: 'test' }, commit: 'a', time: '1',
  serialMs: { p99: 7, max, n: 500 }, stepMs: step(1, 2), gpuPeakBytes: 2 ** 28, load: { animals: 20000 }, race: { blood: step(1, 2), js: step(3, 8), c: step(2, 4), fastest: 'own rounding', steps: 440 } }))
const lands = summary(land, [], [])
assert.deepEqual(races(lands.groups).rows[0].slice(1, 8), ['2 (400)', '8 (400)', '4 (400)', 'own rounding', '3', '4', '2'])
assert.equal(lands.groups[0].current['longest frame ms'], 20)
assert.equal(lands.groups[0].current['GPU objects peak MB'], 256)
assert.match(html(lands), /Blood, plain JavaScript and C/)
const absent = summary([{ ...scenes(['S7'])[0], status: 'absent', error: 'not available: no game', env: { machine: 'test' }, commit: 'a', time: '1' }], [], [])
assert.match(html(absent), /not available/)
show(absent)
// The race: the state gives the waves, and a wrong or absent digest is a fault.
const rival = (add, work) => `let n; export const open = (seed, size, waves) => { n = seed * size + waves[0] }
export const step = () => { for (let i = 0; i < ${work}; i++) Math.sin(i); n += ${add} }; export const hash = () => n`
async function contest([js, free], digest) {
  let n
  globalThis.window = { nullblood: { reset: () => { n = 12 }, tune() {}, step: () => { n++ }, state: () => ({ digest: digest ?? `${n}`, waves: [2] }) } }
  try { return await race({ js, free, seed: 1, size: 10, bench: 1 }) } finally { delete globalThis.window }
}
assert.equal((await contest([rival(1, 1e4)])).fastest, 'same digest')
const two = await contest([rival(1, 1e4), rival(3, 1)])
assert.deepEqual([two.fastest, two.js.n, two.digest], ['own rounding', 400, '452'])
await assert.rejects(contest([rival(2, 1)]), /but plain JavaScript has/)
await assert.rejects(contest([rival(1, 1)], 'x'), /no `digest`/)

const final = runs.map(r => ({ ...r, finalSet: '1' }))
assert.deepEqual(latest([[{ ...smoke[0], scene: 'S0' }], final]), final)

const play = { plan: 'main', step: 'play', status: 'ok', quality: 'medium', run: 'r', of: 1, seq: 0,
  target: 'spin', commit: 'a', data: { width: 100, height: 200, gpuPassMs: { total: { p50: 3 } }, calibrationMs: { p50: 2 } } }
assert.equal(reference([{ ...play, of: 2 }]).games, undefined)
assert.equal(reference([play, { ...play, commit: 'b' }]).games, undefined)
assert.equal(reference([play, { ...play, status: 'part' }]).games.get('spin').length, 1)
const scripted = reference([
  play, { ...play, run: 'old', variant: 'smoke-0-12' },
  { ...play, run: 'repeat', variant: 'smoke-0-30' },
  { ...play, run: 'new', of: 2, variant: 'smoke-0-30' },
  { ...play, run: 'new', of: 2, seq: 1, target: 'myriad', variant: 'win-2280-2520' },
])
assert.equal(scripted.games.get('spin').length, 2)
assert.equal(scripted.games.get('myriad').length, 1)
assert.match(scripted.label, /stored input/)
assert.match(reference([play]).label, /title screens only/)
console.log('medians, smoke, final revision, rivals and phone samples')
