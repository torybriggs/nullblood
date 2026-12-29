// Runs a plan of the phone benchmark in Chrome on this Mac: node tools/lib/bench-run.mjs [device] [plan] [port].
// SHARE=1 uses the shared lock: a quick test of the page, with times that are not valid.
// It is the comparison for a run on the phone. The server (tools/serve) must be on.
// It takes the GPU lock for one slice of about 12 s at a time. The next slice continues the run, as a reload does.
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { openChrome } from './browser.mjs'
import { DEVICES, root } from './files.mjs'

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

const browser = await openChrome(['--enable-unsafe-webgpu'])
try {
  const page = await browser.newPage({
    viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true, storageState: existsSync(state) ? state : undefined,
  })
  page.on('pageerror', (e) => console.error(`[page error] ${e.message}`))
  await page.goto(`http://localhost:${port}/bench/?slice=${slice}`)
  if (!existsSync(state)) await page.click(`button[data-plan="${plan}"]`)
  await page.waitForFunction(() => /^Pause/.test(document.querySelector('#progress').textContent) || document.querySelector('h1')?.textContent.startsWith('Done.'), null, { timeout: 300_000, polling: 200 })
  const text = await page.evaluate(() => (document.querySelector('h1')?.textContent.startsWith('Done.') ? document.querySelector('main').innerText : ''))
  if (text) console.log(text)
  else { writeFileSync(state, JSON.stringify(await page.context().storageState())); process.exitCode = 3 }
} finally { await browser.close() }
