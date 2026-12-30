#!/usr/bin/env node
// How many letters `localStorage` takes in one text, in WebKit and in Chrome: node bench/worlds/quota.mjs
import { openChrome } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'
import { servePages } from '../../tools/lib/pages.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'

const TRY = `
  let low = 0, high = 2 ** 25
  while (high - low > 1000) { const n = (low + high) >> 1; try { localStorage.setItem('t', '1'.repeat(n)); low = n } catch { high = n } }
  localStorage.removeItem('t')
  return low`
const { base, close } = await servePages((path) => `${root}/site${path}`)
await withSafari(async ({ open, run }) => { await open(`${base}/bench/blank.html`); console.log('WebKit', await run(TRY)) })
const browser = await openChrome()
const page = await browser.newPage()
await page.goto(`${base}/bench/blank.html`)
console.log('Chrome', await page.evaluate(`(() => { ${TRY} })()`))
await browser.close()
close()
