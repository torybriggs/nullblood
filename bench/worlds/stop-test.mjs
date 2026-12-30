#!/usr/bin/env node
// The link that a phone opens, and a page that stops in the middle of a step: tools/gpu --share node bench/worlds/stop-test.mjs [port]
// tools/serve must be on. Expected: one `fail`, the larger pictures skipped, all other worlds measured, and the last screen.
import { DEVICES } from '../../tools/lib/files.mjs'
import { openChrome } from '../../tools/lib/browser.mjs'

const port = process.argv[2] ?? '5211', [width, height, deviceScaleFactor] = DEVICES['phone-large-land']
const browser = await openChrome(['--enable-unsafe-webgpu'])
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true })
  const rows = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/telemetry/bench/')) rows.push(JSON.parse(r.postData())) })
  await page.goto(`http://localhost:${port}/bench/?auto=worlds&time=0.1`)
  const start = page.locator('button', { hasText: 'START' })
  await start.click({ timeout: 4000 }).then(() => console.log('tapped START'), () => console.log('started with no tap'))
  await page.waitForFunction(() => /pictures.*64 pictures/.test(document.querySelector('#progress').textContent), null, { timeout: 60_000, polling: 50 })
  await page.reload()
  await page.waitForFunction(() => document.querySelector('h1')?.textContent.startsWith('Done.'), null, { timeout: 100_000, polling: 200 })
  for (const r of rows.filter((r) => r.status !== 'part')) console.log(r.step, r.variant ?? '', r.status, r.data.skipped ? 'skipped' : r.errors[0] ?? '')
  console.log((await page.evaluate(() => document.querySelector('main').innerText)).slice(0, 300))
} finally { await browser.close() }
