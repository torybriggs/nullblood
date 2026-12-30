// Feed the actual Blood command stream to the engine host in headless Chrome.
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import { CHROME, GPU_FLAGS } from '../../tools/lib/os.mjs'

const browser = await chromium.launch({...CHROME,headless:true,args:[
  '--enable-unsafe-webgpu',...GPU_FLAGS,
  '--disable-dawn-features=timestamp_quantization'
]})
try {
  const page = await browser.newPage()
  const files = {'/gpu.js':'../../host/gpu.js','/timer.js':'../../host/timer.js','/fx.wasm':'out/fx.wasm'}
  await page.route('http://localhost/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({body:'<!doctype html>',contentType:'text/html',
      headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}})
    if (!files[path]) return route.fulfill({status:404})
    await route.fulfill({body:await readFile(files[path]),contentType:path.endsWith('.js')?'text/javascript':'application/wasm'})
  })
  await page.goto('http://localhost/')
  console.log(browser.version(),await page.evaluate(async () => {
    const {createDecoder} = await import('/gpu.js')
    const adapter = await navigator.gpu.requestAdapter() ?? await navigator.gpu.requestAdapter()
    const timed = adapter.features.has('timestamp-query')
    const device = await adapter.requestDevice({requiredFeatures: timed ? ['timestamp-query'] : []})
    // Retain the benchmark texture only for a read after the timed draws.
    const makeTexture = device.createTexture.bind(device)
    let hdr
    device.createTexture = desc => {
      const texture = makeTexture(desc)
      if (desc.label === 'FX HDR') hdr = texture
      return texture
    }
    const errors = []
    device.onuncapturederror = e => errors.push(e.error.message)
    let result = Promise.withResolvers()
    let steps = 128
    const host = createDecoder(device,null,e => errors.push(e),(_,buf) => {
      const data = new Float32Array(buf)
      let lo = 1, hi = -1
      const y = steps/128
      const fade = Math.min(1,2-y/2)
      for (let i = 0; i < data.length; i += 8) {
        lo = Math.min(lo,data[i])
        hi = Math.max(hi,data[i])
        if (!(Math.abs(data[i]) <= 1+y*0.25 && data[i+1] === y && Math.abs(data[i+2]) <= 1+y*0.25 &&
              data[i+3] === fade && data[i+4] === fade && data[i+5] === fade && data[i+6] === fade && data[i+7] === fade)) {
          result.reject(Error('Bad particle '+i/8+' '+data.slice(i,i+8)))
          return
        }
      }
      if (data.length !== 8000000 || !(hi-lo > 1.99)) result.reject(Error('Missing particles'))
      result.resolve(data.length/8)
    })
    const bytes = await (await fetch('/fx.wasm')).arrayBuffer()
    const {instance} = await WebAssembly.instantiate(bytes,{env:{
      fx_submit(at,n,staging) { host.run(instance.exports.memory.buffer,at,n,staging) }
    }})
    const e = instance.exports
    e.__wasm_call_ctors?.()
    const id = e.fx_open()
    const cpu = [], gpu = [], single = []
    for (let i = 0; i < 128; i++) {
      const start = performance.now()
      if (e.fx_cpu(id) !== 200000) throw Error('Bad CPU count')
      if (i >= 28) cpu.push(performance.now()-start)
    }
    for (let i = 0; i < 128; i++) {
      const prev = host.times().gpuMs
      const start = performance.now()
      e.fx_gpu(id,i === 127)
      await device.queue.onSubmittedWorkDone()
      if (i >= 28 && i < 127) single.push(performance.now()-start)
      if (timed) {
        for (let j=0; j<20 && host.times().gpuMs === prev; j++) await new Promise(r => setTimeout(r,1))
        if (host.times().gpuMs === prev) throw Error('Missing timestamp')
      }
      if (errors.length) throw Error(errors.join('\n'))
      if (i >= 28 && timed) gpu.push(host.times().gpuMs.total)
    }
    const count = await Promise.race([result.promise,new Promise((_,fail) => setTimeout(() => fail(Error('Read timeout')),5000))])
    const wall = []
    for (let i = 0; i < 5; i++) {
      const start = performance.now()
      for (let j = 0; j < 200; j++) e.fx_gpu(id,false)
      await device.queue.onSubmittedWorkDone()
      wall.push((performance.now()-start)/200)
    }
    // All dispatches write the same storage. Verify the accumulated steps,
    // including the automatic restart every 512 ticks.
    result = Promise.withResolvers()
    steps = (128+1000+1)%512
    e.fx_gpu(id,true)
    await Promise.race([result.promise,new Promise((_,fail) => setTimeout(() => fail(Error('Read timeout')),5000))])
    const stats = list => {
      list.sort((a,b) => a-b)
      return {samples:list.length,ms50:list[Math.floor(.5*list.length)],ms99:list[Math.floor(.99*list.length)]}
    }
    if (errors.length) throw Error(errors.join('\n'))
    async function coverage() {
      const size = 1920*1080*8
      const read = device.createBuffer({size,usage:GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ})
      const encoder = device.createCommandEncoder()
      encoder.copyTextureToBuffer({texture:hdr},{buffer:read,bytesPerRow:1920*8},[1920,1080])
      device.queue.submit([encoder.finish()])
      await read.mapAsync(GPUMapMode.READ)
      const pixels = new Uint16Array(read.getMappedRange())
      let covered = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] >= 0x7c00) throw Error('Bad HDR value')
        if (pixels[i] > 0) covered++
      }
      read.destroy()
      if (covered < 100000) throw Error('Too few lit pixels: '+covered)
      return covered
    }
    const draws = []
    for (const [n,lit,cpu] of [[100000,false,true],[100000,false,false],[100000,true,false],[1000000,false,false],[1000000,true,false]]) {
      host.reset()
      const handle = e.fx_draw_open(cpu ? 1 : n,lit,cpu ? n : 0)
      const all = [], elapsed = []
      for (let i = 0; i < 128; i++) {
        const prev = host.times().gpuMs
        const start = performance.now()
        e.fx_draw(handle)
        await device.queue.onSubmittedWorkDone()
        if (i >= 28) elapsed.push(performance.now()-start)
        if (timed) {
          for (let j=0; j<20 && host.times().gpuMs === prev; j++) await new Promise(r => setTimeout(r,1))
          if (host.times().gpuMs === prev) throw Error('Missing draw timestamp')
          if (i >= 28) all.push(host.times().gpuMs.total)
        }
        if (errors.length) throw Error(errors.join('\n'))
      }
      draws.push({n,lit,cpu,covered:await coverage(),gpu:stats(all),wall:stats(elapsed)})
    }
    if (errors.length) throw Error(errors.join('\n'))
    return JSON.stringify({draws,count,cpuStepAndStage:stats(cpu),gpuCompute:stats(gpu),wallSingle:stats(single),wall200:wall})
  }))
} finally { await browser.close() }
