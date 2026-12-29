// tools/gpu --share node games/labpost/tour.mjs
import { openGame } from '../../tools/lib/browser.mjs'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
for (const [device,quality] of [['desktop',2],['phone',1],['phone-large-land',1]]) {
  const { browser, page, errors } = await openGame('labpost', {
    device, query: 'paused&seed=1&quality='+quality+'&scale='+(quality===1 ? 2 : 1)
  })
  try {
    const shots = await page.evaluate(async () => {
      const app = window.nullblood
      const shots = []
      const key = k => {
        app.key(k,true)
        app.step(1)
        app.key(k,false)
        app.step(1)
      }
      const frame = async () => {
        app.step(1)
        app.draw()
        await app.idle()
      }
      app.step(48)
      for (let i=0; i<12; i++) await frame()
      shots.push(await app.capture())
      const fields = ['mirror','mist','shafts','bounce','ao','focus','motion','meter','bloom','scale','clouds','waves']
      // Chrome reads timestamps asynchronously. Allow another frame for a pending map.
      const verify = async name => {
        const state = app.state()
        const label = {mirror:'reflections', meter:'exposure', waves:'ocean', scale:'taau'}[name] ?? name
        if (name==='ao') return // This pass also clears visibility to white when off.
        const enabled = name==='scale' ? state.scale===67
          : name==='bloom' && app.env.quality<2 ? !state.bloom : state[name]
        for(let retry=0; retry<4; retry++) {
          await new Promise(resolve=>setTimeout(resolve,5))
          const times = app.perf().gpuMs
          if ('total' in times && (label in times)===enabled) return
          await frame()
        }
        throw Error('Expected '+label+' '+enabled+', got '+Object.keys(app.perf().gpuMs))
      }
      for (const [index,name] of fields.entries()) {
        const before = app.state()
        if (index!==before.index) throw Error('Wrong study '+before.index)
        key('Space')
        await frame()
        await verify(name)
        if (app.state()[name]===before[name]) throw Error('Did not switch '+name)
        key('Space')
        await frame()
        await verify(name)
        if (app.state()[name]!==before[name]) throw Error('Did not restore '+name)
        if (name==='waves') shots.push(await app.capture())
        key('ArrowRight')
      }
      await frame()
      if (app.state().index!==0) throw Error('Did not return to the temple')
      return shots
    })
    await page.setViewportSize({width:777,height:435})
    await page.evaluate(async () => { nullblood.step(2); await nullblood.capture() })
    assert.deepEqual(errors,[])
    for(const [i,png] of shots.entries()) {
      const name = i===0 ? 'vesper' : 'sea'
      assert(png.length>12000,'Empty '+name)
      await writeFile('.build/post-'+name+'-'+device+'.png',Buffer.from(png.split(',')[1],'base64'))
    }
    console.log(device,'twelve controls, two views and resize passed')
  } finally { await browser.close() }
}
