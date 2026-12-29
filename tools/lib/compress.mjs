// Reads a file for the server, with Brotli if the browser accepts it. It keeps the result until the file changes.
import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'

const run = promisify(brotliCompress)
const pack = (bytes, quality) => run(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } })
const TEXT = new Set(['.wasm', '.js', '.html', '.css', '.svg', '.json'])
const kept = new Map()

/** Gives `{ bytes, headers }`. */
export async function readPacked(file, accepts = '') {
  if (!TEXT.has(extname(file))) return { bytes: await readFile(file), headers: {} }
  const headers = { vary: 'accept-encoding' }
  if (!/\bbr\b/.test(accepts)) return { bytes: await readFile(file), headers }
  const { mtimeMs, size } = await stat(file)
  const key = `${mtimeMs} ${size}`
  if (kept.get(file)?.key !== key) {
    // Quality 5 takes about 6 ms. Quality 11 is 10% smaller but takes up to 0.6 s, so the next request gets it.
    const bytes = await readFile(file)
    const entry = { key, bytes: await pack(bytes, 5) }
    kept.set(file, entry)
    pack(bytes, 11).then((best) => { entry.bytes = best })
  }
  return { bytes: kept.get(file).bytes, headers: { ...headers, 'content-encoding': 'br' } }
}
