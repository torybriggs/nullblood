// Serves the files of a build to a browser test on a free port of this Mac. The files come from disk each time, so no visit has a network time.
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { TYPES } from './files.mjs'

/** `find(path)` gives the file of a path. `script` runs in each page before the game, and `apart` in each worker that compiles shaders. Gives `{ base, close }`. */
export async function servePages(find, script = '', apart = '') {
  const server = createServer(async (request, response) => {
    let path = new URL(request.url, 'http://x').pathname
    if (path.endsWith('/')) path += 'index.html'
    try {
      let body = await readFile(find(path))
      if (script && path.endsWith('.html')) body = `${body}`.replace('<meta charset', `<script>${script}</script><meta charset`)
      if (apart && path.endsWith('/compiler.js')) body = `${apart}\n${body}`
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' }).end(body)
    } catch { response.writeHead(404).end() }
  }).listen(0, '127.0.0.1')
  await new Promise((done) => server.on('listening', done))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close() } }
}
