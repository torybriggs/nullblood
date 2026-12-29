// The tools and old links: what has the names from before 2026-12-29 still works.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { newest } from '../../tools/harness/phone-table.mjs'
import { samples } from '../../tools/harness/phone.mjs'
import { readLog } from '../../tools/harness/replay.mjs'
import { oldLinks } from '../../tools/lib/links.mjs'
import { folderOf } from '../../tools/lib/old.mjs'
import { readVisit } from '../../tools/lib/visits.mjs'

const folder = (t) => { const dir = mkdtempSync(join(tmpdir(), 'nullblood-old-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir }

test('old and new rows of the phone are one game', (t) => {
  const dir = folder(t), row = (game, session, time) => ({
    source: 'device', time, session, ticks: 60, frames: 100, playMinutes: 1, cpuMs: { n: 300, p50: 1, p99: 2 }, late: [], env: { game, width: 1902, height: 1074, browser: 'iPhone' },
  })
  const rows = [row('wold', 'a', '2026-12-28T10:00:00Z'), row('slumberfell', 'b', '2026-12-30T10:00:00Z'), row('marrow', 'c', '2026-12-28T11:00:00Z'), { source: 'inputs', session: 'c', game: 'marrow', build: 'x', from: 0, to: 0, events: [], start: { saved: '' } }]
  writeFileSync(join(dir, 'device.jsonl'), rows.map((r) => JSON.stringify(r) + '\n').join(''))
  assert.deepEqual(newest(samples([dir])).map((v) => [v.game, v.session, v.visits]), [['slumberfell', 'b', 2], ['heartstitch', 'c', 1]])
  assert.equal(readVisit(dir, 'c').begin.game, 'heartstitch')
})

test('an old log plays in the game with the new name', (t) => {
  const file = join(folder(t), 'log.json')
  writeFileSync(file, JSON.stringify({ version: 2, game: 'wold', ticks: 3, events: [] }))
  assert.equal(readLog(file, 'slumberfell').ticks, 3)
  assert.throws(() => readLog(file, 'heartstitch'))
})

test('a copy of an old dist/ has the old folder', (t) => {
  const dir = folder(t)
  mkdirSync(join(dir, 'wold'))
  assert.equal(folderOf(dir, 'slumberfell'), 'wold')
  assert.equal(folderOf(dir, 'heartstitch'), 'heartstitch')
  mkdirSync(join(dir, 'slumberfell'))
  assert.equal(folderOf(dir, 'slumberfell'), 'slumberfell')
})

test('an old link leads to the new address with its query and its hash', (t) => {
  const dir = folder(t)
  mkdirSync(join(dir, 'slumberfell')); writeFileSync(join(dir, 'slumberfell/index.html'), '')
  mkdirSync(join(dir, 'wold')); writeFileSync(join(dir, 'wold/game.wasm'), 'an old build')
  oldLinks(dir)
  assert.equal(existsSync(join(dir, 'wold/game.wasm')), false)
  assert.equal(existsSync(join(dir, 'marrow')), false) // There is no game to go to.
  const html = readFileSync(join(dir, 'wold/index.html'), 'utf8')
  assert.match(html, /<title>Slumberfell<\/title>/)
  let went
  new Function('location', /<script>(.*)<\/script>/.exec(html)[1])({ search: '?seed=1&debug', hash: '#here', replace: (to) => { went = new URL(to, 'https://x.example/a/wold/').href } })
  assert.equal(went, 'https://x.example/a/slumberfell/?seed=1&debug#here')
})
