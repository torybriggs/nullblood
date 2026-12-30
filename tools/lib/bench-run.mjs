// Runs a plan of the phone benchmark in Chrome on this Mac: node tools/lib/bench-run.mjs [device] [plan] [port].
// WEBKIT=1 runs it in WebKit, the engine of Safari. There it starts from the link that a phone opens (`?auto=`).
// SHARE=1 uses the shared lock: a quick test of the page, with times that are not valid.
// It is the comparison for a run on the phone. The server (tools/serve) must be on.
// It takes the GPU lock for one slice of about 12 s at a time. The next slice continues the run, as a reload does.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { openChrome } from './browser.mjs'
import { DEVICES, root } from './files.mjs'
import { withSafari } from './safari.mjs'

const [device = 'phone-large', plan = 'main', port = '5211', slice] = process.argv.slice(2)
const [width, height, deviceScaleFactor] = DEVICES[device]
const state = join(root, '.build', `bench-${device}-${plan}.json`)

if (!slice) {
  mkdirSync(join(root, '.build'), { recursive: true })
  rmSync(state, { force: true })
  let status = 3
  while (status === 3) status = spawnSync(join(root, 'tools/gpu'), [...process.env.SHARE ? ['--share'] : [], process.execPath, process.argv[1], device, plan, port, '12'], { stdio: 'inherit' }).status
  process.exit(status)
}

const address = `http://localhost:${port}/bench/`
const ENDED = `/^Pause/.test(document.querySelector('#progress')?.textContent) || !!document.querySelector('h1')?.textContent.startsWith('Done.')`
const LAST = `document.querySelector('h1')?.textContent.startsWith('Done.') ? document.querySelector('main').innerText : ''`

/** The text of the last screen, or nothing and the state of the page is in the file for the next slice. */
function end(text, kept) {
  if (text) console.log(text)
  else { writeFileSync(state, JSON.stringify(kept)); process.exitCode = 3 }
}

if (process.env.WEBKIT) {
  await withSafari(async ({ open, run, size }) => {
    await size(width, height)
    if (existsSync(state)) {
      await open(`${address}blank.html`)
      await run(`for (const [name, text] of Object.entries(${readFileSync(state, 'utf8')})) localStorage.setItem(name, text)`)
    }
    await open(`${address}?slice=${slice}&auto=${plan}`)
    // A step can open a new page, and then this question has no answer.
    while (!await run(`return ${ENDED}`).catch(() => false)) await pause(300)
    end(await run(`return ${LAST}`), await run('return { ...localStorage }'))
  }, 170)
} else {
  const browser = await openChrome(['--enable-unsafe-webgpu'])
  try {
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true, storageState: existsSync(state) ? state : undefined,
    })
    page.on('pageerror', (e) => console.error(`[page error] ${e.message}`))
    await page.goto(`${address}?slice=${slice}`)
    if (!existsSync(state)) await page.click(`button[data-plan="${plan}"]`)
    await page.waitForFunction(ENDED, null, { timeout: 300_000, polling: 200 })
    end(await page.evaluate(LAST), await page.context().storageState())
  } finally { await browser.close() }
}
