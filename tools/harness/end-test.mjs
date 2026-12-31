// The page that tests a phone (site/bench) opens a game and closes it. The last record of the game has no fault that the close made. Use the Kite build.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { openChrome } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { servePages } from '../lib/pages.mjs'
import { underGPU } from './run.mjs'

await underGPU([], true)
const { base, close } = await servePages((path) => join(root, path.startsWith('/bench') ? 'site' : 'dist', path))
const browser = await openChrome(['--enable-unsafe-webgpu'])
try {
  const page = await browser.newPage()
  await page.addInitScript(() => { top.sent ??= []; navigator.sendBeacon = (_, text) => top.sent.push(JSON.parse(text)) })
  await page.goto(`${base}/bench/blank.html`)
  const { sent, left } = await page.evaluate(async () => {
    const { openGame } = await import('/bench/game.js')
    for (let i = 0; i < 3; i++) await (await openGame('kite', 'stats=0')).close()
    return { sent: window.sent.filter((r) => r.source === 'device'), left: document.querySelectorAll('iframe').length }
  })
  assert.deepEqual(sent.map((r) => r.errors), [[], [], []])
  assert.equal(left, 0)
} finally { await browser.close(); close() }
console.log('three games ended, and none of them reports a fault')
