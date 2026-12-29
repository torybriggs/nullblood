// Run under tools/gpu. Compare the first frame after a cut or resize with a fresh history.
import { openGame } from '../../tools/lib/browser.mjs'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const { browser, page, errors } = await openGame('labpost', { size: [960, 540], query: 'paused&quality=high&seed=4' })
const save = (name, png) => writeFile(`.build/post-${name}.png`, Buffer.from(png.split(',')[1], 'base64'))
try {
  const render = async (warm, cut, disabled) => page.evaluate(async ({ warm, cut, disabled }) => {
    const app = window.nullblood
    app.reset(4)
    app.key("KeyN",true)
    if (disabled) app.key('KeyJ', true)
    app.step(37)
    app.key("KeyN",false)
    if (disabled) app.key('KeyJ', false)
    if (warm) {
      for (let i = 0; i < 12; i++) { app.step(1); app.draw() }
    } else app.step(12)
    if (cut) app.key('Space', true)
    app.step(1)
    return app.capture()
  }, { warm, cut, disabled })
  const before = await render(true, false, true)
  const after = await render(true, false, false)
  assert(before !== after, 'TAA did not change the frame')
  await save('no-taa', before)
  await save('taa', after)
  const cut = await render(true, true, false)
  assert(cut !== after, 'Cut did not move the camera')
  assert(cut === await render(false, true, false), 'Cut kept stale history')
  await save('cut', cut)
  await page.setViewportSize({ width: 773, height: 431 })
  const resized = await page.evaluate(() => nullblood.capture())
  assert(resized === await render(false, true, false), 'Resize kept stale history')
  assert.deepEqual(errors, [])
  console.log('TAA changed the moving fence. Cut and odd-size resize matched fresh histories.')
} finally {
  await browser.close()
}
