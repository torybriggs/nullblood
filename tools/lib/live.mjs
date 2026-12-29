// `tools/serve --live`: builds a game when its files, the engine or the host change, and tells its open pages at `GET /live?game=NAME`.
// Messages: { kind: 'build', id, code } at the start and after each build (`code`: more than a level file changed), { kind: 'error', text },
// and { kind: 'level', name } as soon as a level file changes, before its build. Only a game with an open page is built.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, watch } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { root, takesMerges } from './files.mjs'
import { lockPath } from './os.mjs'

const run = promisify(execFile)
/**
 * A build that somebody waits for, so it does not stand behind the tests of all threads: one at a time for the full machine.
 * After a fault the message is the text of the compiler.
 */
export async function buildNow(game) {
  const env = { ...process.env, CPU_SLOTS: lockPath('cpu') + '-live', CPU_COUNT: '1' }
  try { await run('tools/cpu', ['tools/build', game], { cwd: root, env, maxBuffer: 1 << 26 }) } catch (e) {
    throw Error(`${e.stdout ?? ''}${e.stderr ?? e.message}`.trim().slice(0, 4000))
  }
}
/** Files that do not change a build. */
const OTHER = /(^|\/)\.|~$|\.blood\.|_tests\.blood$|\/(plays|goldens|tests)\//

/** The same build has the same id, so a changed comment does not load the page again. */
function idOf(game) {
  const folder = join(root, 'dist', game), sum = createHash('sha256')
  for (const file of readdirSync(folder, { recursive: true }).sort()) if (/\.(js|wasm|html)$|^assets\/.*\./.test(file)) sum.update(readFileSync(join(folder, file)))
  return sum.digest('hex').slice(0, 16)
}

export function createLive() {
  if (process.env.SERVE_DIST !== undefined) throw Error('--live does not work with SERVE_DIST: a frozen copy has no source')
  if (takesMerges(root)) throw Error('--live does not work in the checkout of tools/merge: use a worktree')
  const pages = new Map() // The response of each open page, and its game.
  const faults = new Map() // The last fault of a game, for a page that comes later.
  const wanted = new Set()
  const code = new Set() // The games with a change that is not only a level.
  let busy = false, timer

  const send = (game, message, to = [...pages].filter(([, g]) => g === game).map(([page]) => page)) => {
    for (const page of to) page.write(`data: ${JSON.stringify(message)}\n\n`)
  }

  async function build() {
    if (busy) return // The loop below also takes what comes now.
    busy = true
    for (const game of wanted) {
      wanted.delete(game)
      try {
        await buildNow(game)
        faults.delete(game)
      } catch (e) { faults.set(game, e.message) }
      if (!wanted.has(game)) send(game, faults.has(game) ? { kind: 'error', text: faults.get(game) } : { kind: 'build', id: idOf(game), code: code.delete(game) })
    }
    busy = false
  }

  for (const folder of ['games', 'engine', 'host']) watch(join(root, folder), { recursive: true }, (_, file) => {
    if (!file || OTHER.test(file)) return
    const [, game, name] = folder === 'games' && /^(\w+)\/levels\/(\w+)\.blood$/.exec(file) || []
    for (const page of new Set(pages.values())) if (folder !== 'games' || file.startsWith(`${page}/`)) { wanted.add(page); if (!game) code.add(page) }
    if (game) send(game, { kind: 'level', name })
    clearTimeout(timer)
    timer = setTimeout(build, 60) // A text editor saves in some steps.
  })
  setInterval(() => { for (const page of pages.keys()) page.write(':\n\n') }, 25_000) // A proxy ends a line that is silent.

  /** `GET /live?game=NAME` */
  return function connect(game, response, headers) {
    if (!/^\w+$/.test(game ?? '') || !existsSync(join(root, 'dist', game, 'game.wasm'))) throw Object.assign(Error('no such game'), { status: 404 })
    const id = idOf(game)
    response.writeHead(200, { 'content-type': 'text/event-stream', ...headers })
    response.on('close', () => pages.delete(response))
    pages.set(response, game)
    send(game, { kind: 'build', id }, [response]) // The page compares each later build with this one.
    if (faults.has(game)) send(game, { kind: 'error', text: faults.get(game) }, [response])
    wanted.add(game) // The code can be newer than `dist`.
    code.add(game)
    build()
  }
}
