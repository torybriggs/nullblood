#!/usr/bin/env node
// Runs the test "Original against Nullblood" of /bench/ on this Mac: tools/gpu node bench/afterglow/page-test.mjs [--browser safari] [--time 1] [--plan where]
// Chrome has the phone profile. Make the page first: node bench/afterglow/page.mjs. Then tools/phone <run> prints the result.
// Safari has a hidden window with no animation frames, so a timer replaces them: its live part is only a test that the page works.
// All steps in Safari take longer than one job of the card can. Run them in parts: --steps low,medium,high and --steps live-original-1,live-port-1
// It fails if a step fails, or if a page asks another server for something.
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { args } from '../../tools/lib/args.mjs'
import { DEVICES, root } from '../../tools/lib/files.mjs'
import { FRAMES, withSafari } from '../../tools/lib/safari.mjs'
import { CHROME, GPU_FLAGS } from '../../tools/lib/os.mjs'

const { values: o } = args(import.meta.url, { options: {
  browser: { type: 'string', default: 'chrome' }, time: { type: 'string', default: '1' }, device: { type: 'string', default: 'phone-large' }, steps: { type: 'string', default: '' }, plan: { type: 'string', default: 'versus' },
} })
const port = 5600 + Math.floor(Math.random() * 300)
const server = spawn(join(root, 'tools/serve'), [`${port}`], { stdio: 'ignore' })
process.once('exit', () => server.kill())
const url = `http://localhost:${port}/bench/?time=${o.time}${o.steps && `&steps=${o.steps}`}`
const BUTTON = `document.querySelector('button[data-plan="${o.plan}"]')`
const END = `document.querySelector('h1')?.textContent.startsWith('All results')`

async function chrome() {
  const [width, height, deviceScaleFactor] = DEVICES[o.device]
  const browser = await chromium.launch({ ...CHROME, headless: true, args: ['--enable-unsafe-webgpu', ...GPU_FLAGS, '--disable-audio-output'] })
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true })
    const others = []
    page.on('request', (r) => { if (/^(http|ws)/.test(r.url()) && new URL(r.url()).host !== `localhost:${port}`) others.push(r.url()) })
    page.on('pageerror', (e) => console.error(`[page error] ${e.message}`))
    await page.goto(url)
    await page.waitForFunction(BUTTON)
    await page.evaluate(`${BUTTON}.click()`)
    await page.waitForFunction(END, null, { timeout: 170_000, polling: 200 })
    if (others.length) throw Error(`the page asked other servers: ${others.join(' ')}`)
    return await page.evaluate(`[document.querySelector('main').innerText, sessionStorage.getItem('nullblood-bench')]`)
  } finally { await browser.close() }
}

const safari = () => withSafari(async ({ open, run }) => {
  await open(url)
  return run(`${FRAMES}
    Object.defineProperty(document, 'hidden', { value: false }) // The page waits while it is hidden.
    while (!${BUTTON}) await new Promise((r) => setTimeout(r, 50))
    ${BUTTON}.click()
    while (!(${END})) await new Promise((r) => setTimeout(r, 200))
    return [document.querySelector('main').innerText, sessionStorage.getItem('nullblood-bench')]`)
}, 170)

try {
  await new Promise((r) => setTimeout(r, 400))
  const [text, id] = await (o.browser === 'safari' ? safari() : chrome())
  console.log(text.split('START, 4 minutes')[0].replaceAll('\n\n', '\n'))
  console.log(`tools/phone ${id}`)
  const [, passed, all] = /(\d+) of (\d+) steps passed/.exec(text) ?? []
  if (!all || passed !== all) process.exitCode = 1
} finally { server.kill() }
