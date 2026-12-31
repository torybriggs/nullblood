// A picture that comes during play decodes in its worker (host/late.js), and the page does not do that work in silence. Use the build of labplaces: tools/harness/late-test.mjs [DIST]
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { openChrome } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { servePages } from '../lib/pages.mjs'
import { underGPU } from './run.mjs'

await underGPU(process.argv.slice(2), true)
const [dist = join(root, 'dist')] = process.argv.slice(2)
const { base, close } = await servePages((path) => join(dist, path))
const browser = await openChrome(['--enable-unsafe-webgpu'])
try {
  const page = await browser.newPage(), said = [], place = Promise.withResolvers()
  page.on('console', (m) => { said.push(m.text()); if (m.text() === 'place ready 0') place.resolve() })
  await page.addInitScript(() => {
    window.answers = { good: 0, bad: 0 }
    window.Worker = class extends Worker {
      constructor(url, how) {
        super(url, how)
        if (`${url}`.endsWith('/cutter.js')) this.addEventListener('message', ({ data }) => { if (data.error) answers.bad++; else answers.good++ })
      }
    }
  })
  await page.goto(`${base}/labplaces/index.html?stats=0&seed=1`)
  await Promise.race([place.promise, new Promise((_, no) => setTimeout(() => no(Error(`no place is ready: ${said.join('; ')}`)), 20000))])
  const answers = await page.evaluate(() => window.answers)
  assert.equal(answers.bad, 0)
  assert.ok(answers.good >= 26, `13 pictures need two answers each: ${answers.good}`)
  assert.deepEqual(said.filter((text) => /worker for pictures/.test(text)), [])
} finally { await browser.close(); close() }
console.log('13 pictures decoded in the worker')
