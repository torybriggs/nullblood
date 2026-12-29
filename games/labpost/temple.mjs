// After tools/build labpost, use tools/gpu node games/labpost/temple.mjs.
// Only the named switches change between images. TAA gets twelve prior frames.
import { openGame } from '../../tools/lib/browser.mjs'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const { browser, page, errors } = await openGame('labpost', {
  size: [960,540], query: 'paused&quality=high&seed=2'
})
try {
  let last
  for (const [name,keys] of [['no-fog',['KeyS','KeyR','KeyF']], ['fog',['KeyS','KeyR']], ['shafts',['KeyR']], ['reflections',[]]]) {
    const data = await page.evaluate(async keys => {
      const app = window.nullblood
      app.reset(2)
      for (const key of keys) app.key(key,true)
      app.step(47)
      for (const key of keys) app.key(key,false)
      for (let i=0; i<12; i++) { app.step(1); app.draw() }
      app.step(1)
      return app.capture()
    },keys)
    await writeFile(`.build/post-${name}.png`,Buffer.from(data.split(',')[1],'base64'))
    assert(last !== data, name+' produced no change')
    last = data
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
