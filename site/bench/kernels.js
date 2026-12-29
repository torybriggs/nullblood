// A worker that runs bench/kernels/suite.mjs. It also proves that each Blood kernel gives the same bits as the C one.
import { suite } from './suite.js'

try {
  const [blood, c] = await Promise.all(['blood.wasm', 'c.wasm'].map(async (file) => {
    const response = await fetch(file)
    if (!response.ok) throw Error(`no ${file}: tools/publish could not build it`)
    return response.arrayBuffer()
  }))
  postMessage({ text: suite(blood, c) })
} catch (e) { postMessage({ error: e.message }) }
