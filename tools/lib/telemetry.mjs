// Receives the records of site/bench and writes them to captures/telemetry/<run>/. All data stays on this Mac.
import { execFile } from 'node:child_process'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { root } from './files.mjs'

/** The files that the server gives. The hash test in Node must use the same ones. */
export const dist = process.env.SERVE_DIST ?? join(root, 'dist')
export const folder = join(root, 'captures/telemetry')
const run = promisify(execFile)
const git = async (...args) => (await run('git', args, { cwd: root })).stdout.trim()

export async function readBody(request, limit) {
  const parts = []
  let size = 0
  for await (const part of request) {
    if ((size += part.length) > limit) throw Object.assign(Error('too large'), { status: 413 })
    parts.push(part)
  }
  return Buffer.concat(parts)
}

/** Runs the same hash test in Node, in its own process, so that the server does not stop. */
async function check(game, { options, sha256, hashes }) {
  const bytes = await readFile(join(dist, game, 'game.wasm'))
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) return { error: 'the build changed during the run' }
  const { stdout } = await run(process.execPath, [join(root, 'tools/lib/truth.mjs'), join(dist, game, 'game.wasm'), JSON.stringify(options)])
  const node = JSON.parse(stdout)
  return { ...node, same: hashes.every((h, i) => h === node.hashes[i]) }
}

/** `POST /telemetry/bench/<run>` with one JSON record, or `/telemetry/bench/<run>/<name>.png`. */
export async function receive(path, request) {
  const [, id, image] = /^\/telemetry\/bench\/([\w-]{1,40})(?:\/([\w-]{1,80}\.png))?$/.exec(path) ?? []
  if (!id) throw Object.assign(Error('bad path'), { status: 400 })
  const body = await readBody(request, image ? 40e6 : 1e6)
  const dir = join(folder, id)
  await mkdir(dir, { recursive: true })
  if (image) { await writeFile(join(dir, image), body); return {} }
  const record = { time: new Date().toISOString(), ...JSON.parse(body) }
  // A frozen copy of `dist/` (SERVE_DIST) has its commit in `commit.txt`. The checkout can be newer than it.
  const frozen = await readFile(join(dist, 'commit.txt'), 'utf8').catch(() => undefined)
  record.commit = frozen?.trim() ?? await git('rev-parse', '--short', 'HEAD')
  record.dirty = !frozen && !!await git('status', '--porcelain')
  if (record.step === 'hash' && record.status === 'ok' && /^\w+$/.test(record.target)) {
    record.node = await check(record.target, record.data).catch((e) => ({ error: e.message }))
  }
  await appendFile(join(dir, 'events.jsonl'), `${JSON.stringify(record)}\n`)
  return { same: record.node?.same }
}
