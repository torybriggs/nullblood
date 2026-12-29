// The reports of host/report.js. They are private and stay on this Mac, in captures/reports of the main checkout, so each
// worktree finds the same ones: <id>/report.json, <id>/picture.png, and builds/<hash>.wasm, the code that ran.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { root } from './files.mjs'
import { newRecord } from './old.mjs'
import { dist, readBody } from './telemetry.mjs'

export const reports = process.env.REPORTS ??
  join(dirname(resolve(root, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim())), 'captures/reports')
export const wasmOf = (report) => join(reports, 'builds', `${report.build.slice(0, 16)}.wasm`)

const bad = (message) => { throw Object.assign(Error(message), { status: 400 }) }

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
/** The code that a report ran. A build has one file, for all its reports. */
function keep(build, bytes) {
  mkdirSync(join(reports, 'builds'), { recursive: true })
  writeFileSync(wasmOf({ build }), bytes)
}

/** `POST /report/code`: the build that a page runs, if `dist` has a newer one. */
export async function receiveCode(request) {
  const bytes = await readBody(request, 60e6)
  if (bytes.subarray(0, 4).toString('latin1') !== '\0asm') bad('not a build')
  keep(hash(bytes), bytes)
  return {}
}

/** `POST /report`. The answer has the id. Without an id, the server needs the code first. */
export async function receiveReport(request) {
  const { picture, ...report } = JSON.parse(await readBody(request, 60e6))
  const game = report.log?.game
  if (report.version !== 1 || !/^\w{1,40}$/.test(game ?? '') || !/^[0-9a-f]{64}$/.test(report.build ?? '')) bad('not a report')
  if (!existsSync(wasmOf(report))) {
    const file = join(dist, game, 'game.wasm'), bytes = existsSync(file) ? readFileSync(file) : undefined
    if (!bytes || hash(bytes) !== report.build) return {} // After a new build the page can still run the old one.
    keep(report.build, bytes)
  }
  const image = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(picture ?? '')?.[1] // A game that stopped has none.
  const time = new Date()
  const id = `${game}-${time.toLocaleString('sv', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(/\D/g, '')}-${randomBytes(2).toString('hex')}`
  const commit = existsSync(join(dist, 'commit.txt')) ? readFileSync(join(dist, 'commit.txt'), 'utf8').trim()
    : execFileSync('git', ['describe', '--always', '--dirty'], { cwd: root, encoding: 'utf8' }).trim()
  const made = join(reports, `.${id}`)
  mkdirSync(made)
  if (image) writeFileSync(join(made, 'picture.png'), Buffer.from(image, 'base64'))
  writeFileSync(join(made, 'report.json'), JSON.stringify({ ...report, id, time: time.toISOString(), commit }) + '\n')
  renameSync(made, join(reports, id)) // A reader never finds a half of a report.
  return { id }
}

export const list = () => (existsSync(reports) ? readdirSync(reports) : []).filter((id) => existsSync(join(reports, id, 'report.json')))
  .map(read).sort((a, b) => a.time < b.time ? 1 : -1)

export function read(id) {
  const folder = join(reports, id)
  return { ...newRecord(JSON.parse(readFileSync(join(folder, 'report.json'), 'utf8'))), folder }
}
