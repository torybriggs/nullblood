// A result that depends only on files does not need a second proof. The key is the content of these files, so a change of one byte
// is a new proof. All checkouts share the folder.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const store = join(homedir(), '.cache/ichor/proved')
const sha = (data) => createHash('sha256').update(data).digest('hex')

/** The key of these files and of `more`, a text that also decides the result. */
export const keyOf = (files, more) => sha([process.version, more, ...files.map((f) => f + sha(readFileSync(f)))].join('\n'))
/** The key of a text alone. */
export const textKey = (text) => sha(text)
export const known = (key) => existsSync(join(store, key))
export function keep(key, text) {
  mkdirSync(store, { recursive: true })
  const file = join(store, key)
  writeFileSync(file + process.pid, text)
  renameSync(file + process.pid, file)
}

/** `run` gives a text, or throws. The answer is [text, true if it was proved before]. */
export async function proved(files, more, run) {
  const key = keyOf(files, more)
  if (known(key)) return [readFileSync(join(store, key), 'utf8'), true]
  const text = await run()
  if (keyOf(files, more) === key) keep(key, text) // Else someone changed a file during the run.
  return [text, false]
}
