// Run with tools/gpu. The test compares each pair with the same native TAA frame.
import { openGame } from '../../tools/lib/browser.mjs'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const { browser, page, errors } = await openGame('labpost', { size:[1280,720], query:'paused&quality=high&seed=2' })
try {
  const render = async (key,enabled) => page.evaluate(async ({key,enabled})=>{
    const app = window.nullblood
    app.reset(2)
    if (key) app.key(key,true)
    if (!enabled) app.key('KeyJ',true)
    app.step(40)
    if (key) app.key(key,false)
    app.key('KeyJ',false)
    for (let i=0;i<19;i++) { app.step(1); app.draw() }
    app.step(1)
    const image = await app.capture()
    const canvas = new OffscreenCanvas(1280,720)
    const ctx = canvas.getContext('2d')
    const png = new Image()
    png.src = image
    await png.decode()
    ctx.drawImage(png,0,0)
    const rgb = ctx.getImageData(0,0,1280,720).data
    if (!key) window.reference = rgb
    let sum=0
    for (let i=0;i<rgb.length;i++) sum += (rgb[i]-window.reference[i])**2
    return { image, rms:Math.sqrt(sum/(1280*720*3)), scale:app.state().scale }
  },{key,enabled})
  const save = (name, result) => writeFile('.build/post-'+name+'.png',Buffer.from(result.image.split(',')[1],'base64'))
  const native = await render(null,true)
  assert.equal(native.scale,100)
  await save('native',native)
  for (const [key,scale] of [['KeyL',50],['KeyU',67],['KeyP',77]]) {
    const spatial = await render(key,false)
    const temporal = await render(key,true)
    assert.equal(spatial.scale,scale)
    assert.equal(temporal.scale,scale)
    if (scale === 67) {
      await save('bilinear',spatial)
      await save('taau',temporal)
    }
    console.log({scale,bilinear:spatial.rms,temporal:temporal.rms})
    assert(temporal.rms<spatial.rms)
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
