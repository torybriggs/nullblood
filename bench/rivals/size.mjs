// Minimal build per engine. Counts only the files that Chrome requests to draw one frame.
// Usage: tools/gpu node bench/rivals/size.mjs   (MODULES as in run.mjs)
import { createServer } from 'node:http'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { gzipSync, brotliCompressSync, constants } from 'node:zlib'
import { CHROME } from '../../tools/lib/os.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const modules = resolve(process.env.MODULES ?? join(here, 'node_modules'))
const require = createRequire(join(modules, 'x.js'))
const { build } = require('esbuild'), { chromium } = require('playwright-core')
const out = await mkdtemp(join(tmpdir(), 'rivals-size-'))
const names = ['three', 'babylon', 'playcanvas', 'pixi', 'phaser']
for (const name of names) await build({
  entryPoints: [join(here, 'size', name + '.js')], outdir: join(out, name), entryNames: 'main',
  bundle: true, minify: true, splitting: true, format: 'esm', nodePaths: [modules], logLevel: 'error',
})
const server = createServer(async (req, res) => {
  if (req.url.endsWith('/')) return res.writeHead(200, { 'content-type': 'text/html' }).end('<body><script type="module" src="main.js"></script>')
  const body = await readFile(join(out, req.url)).catch(() => null)
  res.writeHead(body ? 200 : 404, { 'content-type': 'text/javascript' }).end(body)
}).listen(0, '127.0.0.1')
await new Promise(r => server.on('listening', r))
const browser = await chromium.launch({ ...CHROME, headless: true })
try {
  for (const name of names) {
    const page = await browser.newPage(), files = new Set()
    page.on('response', r => { if (r.url().endsWith('.js') && r.ok()) files.add(new URL(r.url()).pathname) })
    page.on('pageerror', e => console.error(name, e.message))
    await page.goto(`http://127.0.0.1:${server.address().port}/${name}/`)
    await page.waitForFunction(() => window.ok !== undefined, null, { timeout: 15000 })
    await page.waitForLoadState('networkidle')
    const bodies = await Promise.all([...files].map(f => readFile(join(out, f))))
    const kb = f => +(bodies.reduce((s, b) => s + f(b).length, 0) / 1000).toFixed(1)
    console.log(JSON.stringify({
      engine: name, ok: await page.evaluate(() => window.ok), files: files.size,
      minifiedKB: kb(b => b), gzipKB: kb(b => gzipSync(b, { level: 9 })),
      brotliKB: kb(b => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })),
    }))
    await page.close()
  }
} finally {
  await browser.close(); server.close(); await rm(out, { recursive: true, force: true })
}
