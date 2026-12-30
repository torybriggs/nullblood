// Reads and saves the level files of this checkout for the editor: GET and PUT /level/<game>/<name>. Only `tools/serve --edit` has it.
// A level is the text between `r"` and `"` in `games/<game>/levels/<name>.blood`. A save changes this text and nothing else:
// it makes no file, and the text cannot end its string, so no code comes in. Each other page is refused.
// The game reads the text first (its build in dist/), and a text with a fault is not saved.
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { lstat, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadGame } from '../../host/wasm.js'
import { noGpu } from './nogpu.mjs'
import { root as here, takesMerges } from './files.mjs'
import { readBody } from './telemetry.mjs'

const LIMIT = 512 * 1024
/** The head, the level, the end. The head has only comments, the namespace and the start of one constant. */
const FILE = /^((?:[ \t]*(?:\/\/[^"\n]*|namespace [\w.]+)?\n)*pub const [A-Z][A-Z0-9_]*: str = r")([^"]*)("\s*)$/

const no = (status, message) => Object.assign(Error(message), { status })
const parse = (body) => { try { return JSON.parse(body) ?? {} } catch { throw no(400, 'send JSON') } }
/** Two saves with the same stamp have the same text. */
export const stamp = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)

/** The names of this server: this machine, and its name in the network of Tailscale if that runs. */
function ownNames() {
  const names = ['127.0.0.1', 'localhost']
  try { names.push(JSON.parse(execFileSync('tailscale', ['status', '--json', '--peers=false'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })).Self.DNSName.replace(/\.$/, '').toLowerCase()) } catch {}
  return names
}

/** What the reader of the game finds wrong in a text: `[{ line, text }]`. It is the reader that the page has, from the same build. */
async function faultsOf(root, game, text) {
  const bytes = await readFile(join(root, 'dist', game, 'game.wasm')).catch(() => { throw no(409, `build the game first: tools/build ${game}`) })
  const module = await loadGame(bytes, noGpu)
  if (!module.exports.nullblood_level_check) throw no(409, `${game} has no levels: build it again`)
  return JSON.parse(module.told('nullblood_level_check', text))
}

export function createLevels(root = here, { check = faultsOf, names = ownNames() } = {}) {
  if (process.env.SERVE_DIST !== undefined) throw Error('--edit does not work with SERVE_DIST: a frozen copy has no source')
  if (takesMerges(root)) throw Error('--edit does not work in the checkout of tools/merge: use a worktree')

  /** The address that the browser used, if it is one of ours. A name that points to us for a trick (DNS rebinding) is not. */
  function originOf({ host = '' }) {
    const name = host.replace(/:\d+$/, '')
    if (!names.includes(name)) throw no(403, 'this address has no editor')
    return `${name.endsWith('.ts.net') ? 'https' : 'http'}://${host}`
  }

  async function open(path) {
    const [, game, name] = /^\/level\/([a-z][a-z0-9]*)\/([a-z][a-z0-9_]*)$/.exec(path) ?? []
    if (!game) throw no(400, 'this is not the address of a level')
    const local = ['games', game, 'levels', `${name}.blood`]
    const file = join(root, ...local)
    const info = await lstat(file).catch(() => { throw no(404, `there is no level ${name}`) })
    if (!info.isFile() || await realpath(file) !== join(await realpath(root), ...local)) throw no(400, 'a level is a plain file in games/')
    const parts = FILE.exec(await readFile(file, 'utf8'))
    if (!parts) throw no(400, `${name}.blood must have one text: pub const NAME: str = r"..."`)
    return { file, game, head: parts[1], text: parts[2], tail: parts[3], name: local.join('/') }
  }

  let last = Promise.resolve() // One save at a time.
  async function save(path, request) {
    if (request.headers.origin !== originOf(request.headers)) throw no(403, 'only the editor on this address can save')
    if (request.headers['content-type'] !== 'application/json') throw no(415, 'send JSON')
    const { text, stamp: from } = parse(await readBody(request, LIMIT))
    if (typeof text !== 'string' || /["\0-\x08\x0b-\x1f\x7f]/.test(text)) throw no(400, 'a level has no quote mark and no control character')
    const turn = last.then(async () => {
      const read = async () => {
        const level = await open(path)
        if (stamp(level.text) !== from) throw no(409, 'the file changed after this page read it')
        return level
      }
      const faults = await check(root, (await read()).game, text)
      if (faults.length) throw no(422, faults.map((f) => `line ${f.line}: ${f.text}`).join('\n'))
      const level = await read() // Again: a person can save in a text editor during the check.
      const fresh = `${level.file}.${randomUUID()}`
      try {
        await writeFile(fresh, level.head + text + level.tail, { flag: 'wx' })
        await rename(fresh, level.file)
      } finally { await rm(fresh, { force: true }) }
      return { file: level.name, stamp: stamp(text) }
    })
    last = turn.catch(() => {})
    return turn
  }

  return async (path, request) => {
    if (/[%\\]|\.\./.test(request.url ?? '')) throw no(400, 'this is not the address of a level')
    originOf(request.headers)
    if (request.method === 'PUT') return save(path, request)
    if (request.method !== 'GET') throw no(405, 'use GET or PUT')
    const { name, text } = await open(path)
    return { file: name, text, stamp: stamp(text) }
  }
}
