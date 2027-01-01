// Opens a built game in headless Chrome with the real GPU. Each tool that needs a page uses this.
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from 'playwright-core'
import { DEVICES, root, TYPES } from './files.mjs'
import { agent, folderOf } from './old.mjs'
import { CHROME, GPU_FLAGS } from './os.mjs'
import { shaderFault } from './wgsl.mjs'

/** Each Chrome of a tool has these. The clock of the sound runs, but no page opens a sound output: after some runs the output stayed in `coreaudiod` and used a part of a core until its restart. The updater of Chrome starts 20 s after it and keeps its output open, so `close` waited for the updater: up to a minute, with the GPU held. */
export const CHROME_FLAGS = [...GPU_FLAGS, '--disable-audio-output', '--disable-updater-scheduler']
/** Headless Chrome on the real GPU. `args` are more flags. */
export const openChrome = (args = [], more = {}) => chromium.launch({ ...CHROME, headless: true, args: [...CHROME_FLAGS, ...args], ...more })

/** A page fades into the next one only if both ask for it and the new page is fast. Chrome reports the other cases as faults of the page, and they are none. */
export const noFade = (e) => /ViewTransition|^Transition was aborted/.test(e.message)

// The cross-origin headers give the page a clock step of 5 us in place of 100 us.
const ISOLATED = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' }

/** Chrome with no frame limit draws a moving sign of the start as fast as it can. That fills the GPU, and the game does not get its first picture. So the sign stands still. */
export const UNLIMITED = ['--disable-frame-rate-limit', '--disable-gpu-vsync']
export const stillSign = (page) => page.addInitScript(() => {
  const style = new CSSStyleSheet()
  style.replaceSync('#sign path, #tap { animation: none !important }')
  document.adoptedStyleSheets = [style]
})

/** Playwright puts the name of its call before a fault of the page, and the stack of the page after it. */
export const plain = (message) => message.replace(/^page\.evaluate: (Error: )?/, '').split('\n    at ')[0]

/** `limit` is the longest wait for the page in ms: a dead page must not hold the GPU. A measurement (`UNLIMITED`) holds it alone, so it waits less. `size` is [width, height] in CSS pixels in place of the device size. `flags` are more Chrome flags. `query` is the page query, such as `paused&seed=3`. `init` is code that runs before the page. The files come from disk, so no port is in use. `dist` is the folder of the builds. `file` is another build of the game. `scale` is the number of pixels for one CSS pixel: above 1 the page has a touch screen, as a phone. With `origin`, they come from that server. */
export async function openGame(game, { device = 'desktop', size, scale: dpr, file, query = 'paused', flags = [], limit = flags.includes(UNLIMITED[0]) ? 20000 : 60000, init, origin, dist = join(root, 'dist') } = {}) {
  game = folderOf(dist, game)
  if (!existsSync(join(dist, game, 'game.wasm'))) throw Error(`${game} is not built: run tools/build ${game}`)
  if (!DEVICES[device]) throw Error(`unknown device ${device}: use ${Object.keys(DEVICES).join(', ')}`)
  let [width, height, scale] = DEVICES[device]
  if (size) [width, height] = size
  if (dpr) scale = dpr
  const browser = await openChrome(['--enable-unsafe-webgpu', '--disable-dawn-features=timestamp_quantization', ...flags])
  const errors = [] // From the first byte of the page, also before `nullblood.errors` exists.
  let timer
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: scale > 1 })
    if (dist !== join(root, 'dist')) await page.addInitScript(agent)
    if (flags.includes(UNLIMITED[0])) await stillSign(page)
    if (init) await page.addInitScript(init)
    page.on('console', (m) => {
      console.error(`[${m.type()}] ${m.text()}`)
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('pageerror', (e) => { console.error(`[page error] ${e.message}`); errors.push(e.message) })
    if (!origin) await page.route('http://localhost/**', async (route) => {
      const path = new URL(route.request().url()).pathname.slice(1)
      try {
        await route.fulfill({ body: await readFile(file && path.endsWith('/game.wasm') ? file : join(dist, path)), contentType: TYPES[extname(path)] ?? 'application/octet-stream', headers: ISOLATED })
      } catch { await route.fulfill({ status: 404 }) }
    })
    // A picture and a measurement need the full size of the 3D picture. `pace=1` in the query lets it change as in play.
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(Error(`the page of ${game} was not ready after ${limit / 1000} s`), { late: true })), limit) })
    const open = page.goto(`${origin ?? 'http://localhost'}/${game}/index.html?${query}${/(^|&)pace=/.test(query) ? '' : '&pace=0'}`, { timeout: 0 }).then(() => page.evaluate(() => window.ready))
    await Promise.race([open, late])
    return { browser, page, errors }
  } catch (e) { await browser.close(); throw shaderFault(errors) ?? Object.assign(e, { message: plain(e.message) }) } finally { clearTimeout(timer) }
}

/** Parses `ArrowRight@10-40,Space@5`: down before tick 10 and up before tick 40. No end means "stays down". */
export function parseKeys(script = '') {
  return script.split(',').filter(Boolean).flatMap((part) => {
    const m = part.match(/^(\w+)(?:@(\d+)(?:-(\d+))?)?$/)
    if (!m) throw Error(`bad key "${part}": use Code@from-to, such as ArrowRight@10-40`)
    const [, code, from = 0, to] = m
    return [{ code, down: true, at: Number(from) }, ...(to ? [{ code, down: false, at: Number(to) }] : [])]
  }).sort((a, b) => a.at - b.at)
}
