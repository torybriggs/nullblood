// Usage: tools/gpu node bench/rivals/run.mjs <three|pixi> <mode> <n>
// MODULES=<dir> sets the node_modules folder. Default: bench/rivals/node_modules.
// SHOT=<file.png> saves the screenshot, to prove that the page draws.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHROME } from '../../tools/lib/os.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const modules = resolve(process.env.MODULES ?? join(here, 'node_modules'))
const { chromium } = createRequire(join(modules, 'x.js'))('playwright-core')
const [page_, mode, n] = process.argv.slice(2)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' }
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  if (path === '/favicon.ico') return res.writeHead(204).end()
  const file = path.startsWith('/node_modules/') ? join(modules, path.slice(14)) : join(here, 'pages', path)
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch { res.writeHead(404).end() }
}).listen(0, '127.0.0.1')
await new Promise(r => server.on('listening', r))

const args = ['--disable-frame-rate-limit', '--disable-gpu-vsync']
const browser = await chromium.launch({ ...CHROME, headless: true, args })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.error(r.status() + ' ' + r.url()) })
  page.on('pageerror', e => { console.error(e.message); process.exitCode = 1 })
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.goto(`http://127.0.0.1:${server.address().port}/${page_}.html?mode=${mode}&n=${n}`)
  await page.waitForFunction(() => window.result, null, { timeout: 20000 })
  // A case that takes longer must not hold the shared GPU lock.
  const limit = new Promise((_, no) => setTimeout(no, 40000, Error(`${page_} ${mode} ${n}: no result after 40 s`)).unref())
  const result = await Promise.race([page.evaluate(() => window.result), limit])
  const t = Date.now(); await page.screenshot({ path: process.env.SHOT }); const screenshotMs = Date.now() - t
  if (result.backend !== 'webgpu' || result.adapter.fallback) throw Error('Not a hardware WebGPU run: ' + JSON.stringify(result))
  console.log(JSON.stringify({ ...result, screenshotMs, chrome: browser.version() }))
} finally {
  await browser.close()
  server.close()
}
