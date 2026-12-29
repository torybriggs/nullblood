import { readFileSync } from 'node:fs'
const bytes = readFileSync('out/stacks.wasm')
for (const count of [2000,1000]) {
  const e = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
  e.__wasm_call_ctors?.()
  const handle = e.phys_open(count)
  const samples = []
  let pairs = 0
  for (let tick = 0; tick < 720; tick++) {
    const start = performance.now()
    pairs = e.phys_tick(handle)
    if (tick >= 120) samples.push(performance.now()-start)
  }
  samples.sort((a,b) => a-b)
  const low = e.phys_min(handle)
  console.log({node:process.version,count,pairs,lowestTop:low,ms50:samples[300],ms99:samples[594]})
  if (low < 7.4 || pairs < count*.95) throw Error('Unstable stack')
}
