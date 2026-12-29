// node bench/herd/cost.mjs DEVICE QUALITY TICK [hide,hide,...]: GPU time of the parts, alone on the GPU
import { openGame } from '../../tools/lib/browser.mjs'
import { underGPU } from '../../tools/harness/run.mjs'
await underGPU([], !!process.env.SHARE)
const [device,q,at,list='0,1,2,4,8,16,32,47']=process.argv.slice(2)
const s=await openGame(process.env.GAME||'aurochs',{device,flags:['--disable-frame-rate-limit','--disable-gpu-vsync'],query:`paused&quality=${q}&seed=1`})
try { const r=await s.page.evaluate(async({at,list})=>{ const g=window.nullblood; const out=[]
 g.step(1,[['Space',true]]); g.step(1,[['Space',false]]); if(list[0]>=0) g.step(at)
 for(let i=0;i<4;i++){g.draw();await g.idle()}
 for(const round of [0,1]) for(const hide of list){ try { g.tune('hide',hide) } catch {} const t={},f=(k,v)=>(t[k]??=[]).push(v); let prev=null
  for(let i=0;i<36;i++){ g.step(1); g.draw(); await g.idle(); const m=g.perf().gpuMs; if(m!==prev&&i>6){for(const[k,v]of Object.entries(m))f(k,v)} prev=m }
  const med=a=>a.sort((x,y)=>x-y)[a.length>>1]
  if(round) out.push([hide,...Object.entries(t).map(([k,v])=>k+' '+med(v).toFixed(2))].join('  ')) }
 return {out,err:g.errors} },{at:+at,list:list.split(',').map(Number)})
 console.log(r.out.join('\n'), r.err) } finally { await (s.close?.() ?? s.browser.close()) }
