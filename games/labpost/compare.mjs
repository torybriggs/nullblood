// After tools/build labpost run tools/gpu --share node games/labpost/compare.mjs mist
import { openGame } from '../../tools/lib/browser.mjs'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const cases = {
  ocean: ['KeyW',[]],
  clouds: ['KeyO',['KeyW']],
  mist: ['KeyI',['KeyS']],
  focus: ['KeyD',['KeyI']],
  motion: ['KeyM',['KeyI','KeyK']],
  exposure: ['KeyE',['KeyI']],
  bounce: ['KeyH',['KeyR','KeyF','KeyS']],
}
const names = process.argv.slice(2)
const app = await openGame('labpost',{size:[960,540], query:'paused&quality=2&seed=2'})
try {
  const {page,errors} = app
  for (const name of names.length ? names : Object.keys(cases)) {
    const [key,base] = cases[name]
    const coast = name==='clouds' || name==='ocean'
    const render = async keys => page.evaluate(async ({keys,coast}) => {
      const a = window.nullblood
      a.reset(coast ? 5 : 2)
      for (const k of keys) a.key(k,true)
      a.step(47)
      for (const k of keys) a.key(k,false)
      for(let i=0; i<12; i++) { a.step(1); a.draw(); await a.idle(); await new Promise(r=>setTimeout(r,2)) }
      a.step(1)
      const png = await a.capture()
      await new Promise(r=>setTimeout(r,30))
      return { png, active:Object.keys(a.perf().gpuMs), state:a.state() }
    },{keys,coast})
    const before = await render(coast ? [...base,key] : base)
    const after = await render(coast ? base : [...base,key])
    assert.deepEqual(errors,[])
    assert.notEqual(before.png===after.png,true,name+' did not change any pixel')
    assert(!before.active.includes(name) && after.active.includes(name),name+' pass did not switch')
    for (const [prefix,result] of [['no-',before],['',after]]) {
      await writeFile('.build/post-'+prefix+name+'.png',Buffer.from(result.png.split(',')[1],'base64'))
    }
    console.log(name,after.active)
  }
  assert.deepEqual(errors,[])
} finally { await app.browser.close() }
