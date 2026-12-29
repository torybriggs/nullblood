// tools/gpu node games/labpost/grid.mjs [direct|indirect]
// Without an argument compare the pixels and request one visible-count readback.
import { openGame } from '../../tools/lib/browser.mjs'
import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
const mode = process.argv[2]
const { browser, page, errors } = await openGame('labpost', {
  size: [1280,720], query: 'paused&quality=high&seed=3',
  flags: ['--disable-frame-rate-limit','--disable-gpu-vsync']
})
try {
  assert.equal(await page.evaluate(() => nullblood.env.fallback), false)
  if (!mode) {
    const report = []
    page.on('console', m => { if (m.text().startsWith('visible ')) report.push(m.text()) })
    const [a,b] = await page.evaluate(async () => {
      nullblood.key('KeyV', true)
      nullblood.step(60)
      const a = await nullblood.capture()
      await new Promise(r => setTimeout(r, 10))
      nullblood.draw()
      await nullblood.idle()
      nullblood.reset(3)
      nullblood.key('KeyC',true)
      nullblood.step(60)
      return [a,await nullblood.capture()]
    })
    for (const [name,data] of [['indirect',a],['direct',b]]) {
      await writeFile(`.build/post-${name}.png`,Buffer.from(data.split(',')[1],'base64'))
    }
    assert(a === b, 'Indirect draw differs from the unculled frame')
    assert.equal(report.length,1)
    const counts = report[0].match(/\d+/g).map(Number)
    assert(counts.every(n => n > 0 && n < 50000))
    console.log('Identical pixels.',report[0])
  } else {
    assert(['direct','indirect'].includes(mode))
    const sample = await page.evaluate(async mode => {
      const app = window.nullblood
      if (mode === 'direct') app.key('KeyC',true)
      const clock = () => performance.now()
      async function frames(max, ms, collect) {
        const start = clock()
        for (let i=0; i<max && clock()-start<ms; i++) {
          const before = clock()
          app.step(1)
          app.draw()
          const cpu = clock()-before
          await app.idle()
          if (collect) collect.push({cpu,serial:clock()-before,...app.perf().gpuMs})
        }
      }
      await frames(120,3000)
      const records = []
      await frames(600,6000,records)
      const times = {}
      for (const k of Object.keys(records.at(-1))) {
        const a = records.map(row => row[k]).filter(Number.isFinite).sort((a,b) => a-b)
        times[k] = [0.5,0.95,0.99].map(p=>a[Math.floor(p*a.length)])
      }
      return {mode, n:100000, frames:records.length, adapter:app.env.adapter, times}
    }, mode)
    assert(sample.frames >= 20 && sample.times.total)
    console.log(JSON.stringify(sample))
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
