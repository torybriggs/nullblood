// node bench/herd/frames.mjs [ticks]: plays the start of win.play three times at 1440p and compares each tick.
// A frame that is slow in one run only does not come from the game. Alone on the GPU: tools/gpu node ...
import { readFileSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { openGame } from '../../tools/lib/browser.mjs'
import { underGPU } from '../../tools/harness/run.mjs'
await underGPU([], false)
const N=+process.argv[2]||2200, first=process.argv[3]||''
const ev={}; let t=0,held=null
for(const l of readFileSync('games/aurochs/plays/win.play','utf8').split('\n')){ const m=l.match(/^(\d+) (\w+)/); if(!m)continue; const k={space:'Space',left:'ArrowLeft',right:'ArrowRight'}[m[2]]||null
 if(k!==held){const e=ev[t]??=[]; if(held)e.push([held,false]); if(k)e.push([k,true]); held=k} t+=+m[1] }
const all=[]
for(let run=0;run<3;run++){ const s=await openGame('aurochs',{width:2560,height:1440,flags:['--disable-frame-rate-limit','--disable-gpu-vsync','--enable-precise-memory-info'],query:'paused&quality=2&seed=1&pace=0'+first})
 try { const at=run==2?[...all[0]].sort((p,q)=>q[5]-p[5]).reduce((o,x)=>(o.length<5&&o.every(t=>Math.abs(t-x[0])>25)?[...o,x[0]]:o),[]):[]
 const r=await s.page.evaluate(async({N,ev,at})=>{const parts=[]; const g=window.nullblood
 for(let i=0;i<5;i++){g.draw();await g.idle()}
 const a=[]; let heap=performance.memory.usedJSHeapSize
 for(let i=0;i<N;i++){const t=performance.now(); g.step(1,ev[i]??[]); const u=performance.now(); g.draw(); const v=performance.now(); await g.idle(); const w=performance.now(); const h=performance.memory.usedJSHeapSize; a.push([i,u-t,v-u,w-v,h<heap-1e5?1:0,g.perf().gpuMs.scene??0,g.perf().gpuMs.total??0]); heap=h
  if(at.includes(i)){const med=async hide=>{g.tune('hide',hide);const v=[];for(let k=0;k<11;k++){g.draw();await g.idle();if(k>2)v.push(g.perf().gpuMs.scene)}return +v.sort((x,y)=>x-y)[4].toFixed(2)}; const o={tick:i,near:g.state().near,band:g.state().band,all:await med(0)};for(const[n,b]of [['grass',1],['animals',2],['land',4],['dust',8],['night',16],['shadows',32]])o['no '+n]=await med(b); await med(0); parts.push(o)}}
 return {parts,a,err:g.errors,tick:g.state().tick}},{N,ev,at}); all.push(r.a); for(const o of r.parts)console.log(JSON.stringify(o))
 const p=(k,q)=>r.a.map(x=>k?x[k]:x[1]+x[2]+x[3]).sort((x,y)=>x-y)[Math.floor(q*(N-1))].toFixed(2)
 console.log('run',run,'load',loadavg()[0].toFixed(0),...[['step',1],['draw',2],['gpu wait',3],['frame',0]].map(([n,k])=>`${n} ${p(k,.5)}/${p(k,.99)}/${p(k,1)}`),'gc',r.a.filter(x=>x[4]).length,r.err)
 } finally { await (s.close?.() ?? s.browser.close()) } }


writeFileSync('.build/spike.json',JSON.stringify(all))
const q=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor(p*(a.length-1))].toFixed(2), three=a=>`${q(a,.5)}/${q(a,.99)}/${q(a,1)}`
for(const r of [0,1,2]) console.log('run',r,'gpu total',three(all[r].map(x=>x[6])),'frame',three(all[r].map(x=>x[1]+x[2]+x[3])))
const low=k=>all[0].map((_,i)=>Math.min(...all.map(r=>k(r[i]))))
console.log('smallest of three: gpu total',three(low(x=>x[6])),'frame',three(low(x=>x[1]+x[2]+x[3])))
const g=low(x=>x[6]).map((v,i)=>[i,v]).sort((a,b)=>b[1]-a[1]).slice(0,12); console.log('slowest ticks by smallest:',g.map(([i,v])=>`t${i} ${v.toFixed(1)}`).join('  '))
for(const r of [0,1,2]) console.log('long frames run',r,all[r].filter(x=>x[1]+x[2]+x[3]>16.7).map(x=>`t${x[0]} cpu ${(x[1]+x[2]).toFixed(1)} wait ${x[3].toFixed(1)} gpu ${x[6].toFixed(1)}${x[4]?' GC':''}`).join('  '))
