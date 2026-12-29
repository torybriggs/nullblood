// The visits of people on our own address: rows and inputs in captures/telemetry/device.jsonl, and the builds that a phone played.
// All of it stays on this Mac. `tools/phone --replay` plays a visit again.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { unpack } from '../../host/visit.js'
import { root } from './files.mjs'
import { newRecord } from './old.mjs'
import { dist, folder } from './telemetry.mjs'

/** The server of the phone runs in the main checkout, so its records are there. */
export const mainCheckout = () => dirname(resolve(root, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim()))
/** Builds that stay: the last ones, and never more than this together. */
const MOST = 10, MOST_BYTES = 1e9

/** `2026-12-29 01:08`, in the time zone of this Mac. The records have UTC. */
export const local = (time) => new Date(time).toLocaleString('sv').slice(0, 16)

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const isBuild = (file, build) => existsSync(file) && sha(readFileSync(file)) === build

/** Keeps the build of a phone, because the next merge replaces `dist`. The build that was played last is the newest one. */
export function keepBuild(game, build, home = join(folder, 'builds'), from = dist) {
  if (!/^\w{1,40}$/.test(game ?? '') || !/^[0-9a-f]{64}$/.test(build ?? '')) return
  const file = join(home, `${build}.wasm`), now = new Date()
  if (existsSync(file)) return utimesSync(file, now, now)
  if (!isBuild(join(from, game, 'game.wasm'), build)) return // The page is older than the last merge.
  mkdirSync(home, { recursive: true })
  writeFileSync(file, readFileSync(join(from, game, 'game.wasm')))
  const all = readdirSync(home).filter((f) => /^[0-9a-f]{64}\.wasm$/.test(f)).map((f) => ({ path: join(home, f), ...pick(statSync(join(home, f))) })).sort((a, b) => b.mtimeMs - a.mtimeMs)
  let bytes = 0
  for (const [i, f] of all.entries()) if ((bytes += f.size) > MOST_BYTES || i >= MOST) rmSync(f.path)
}
const pick = ({ mtimeMs, size }) => ({ mtimeMs, size })

/** `POST /telemetry`: one row or one part of the inputs. */
export async function keepSample(record, agent = '') {
  await mkdir(folder, { recursive: true })
  await appendFile(join(folder, 'device.jsonl'), `${JSON.stringify({ time: new Date().toISOString(), ...record })}\n`)
  if (record.source === 'inputs' && /iPhone|iPad/.test(agent)) keepBuild(record.game, record.build)
}

/** The file of a build, or nothing. */
export const buildOf = (game, build, dir) => [join(dir, 'builds', `${build}.wasm`), ...[root, mainCheckout()].map((r) => join(r, 'dist', game, 'game.wasm'))].find((file) => isBuild(file, build))

/** One visit with inputs: the newest one, or the one whose session starts with `id`. `events` ends at the first part that is lost. */
export function readVisit(dir, id = '') {
  const file = join(dir, 'device.jsonl')
  // The server can write the last line now.
  const all = existsSync(file) ? readFileSync(file, 'utf8').split('\n').slice(0, -1).filter(Boolean).map((line) => newRecord(JSON.parse(line))) : []
  const session = (id ? all : all.filter((r) => r.source === 'inputs')).findLast((r) => r.session?.startsWith(id))?.session
  return session && gather(all.filter((r) => r.session === session))
}

export function gather(records) {
  // A row or a part can arrive after a later one.
  const rows = records.filter((r) => r.source === 'device').sort((a, b) => a.ticks - b.ticks), parts = records.filter((r) => r.source === 'inputs').sort((a, b) => a.from - b.from || b.to - a.to)
  const events = []
  for (const part of parts) { // A part can come two times.
    if (part.from > events.length) break
    events.push(...unpack(part.events).slice(events.length - part.from))
  }
  return { session: records[0].session, rows, events, begin: parts.find((p) => p.start), sent: Math.max(0, ...rows.map((r) => r.inputs ?? 0)), cut: rows.some((r) => r.cut) }
}
