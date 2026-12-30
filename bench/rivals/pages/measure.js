// Shared measurement loop. frame(i) does the simulation update and the render submit.
export async function measure({ frame, device, info }) {
  const raf = () => new Promise(requestAnimationFrame)
  const done = () => device.queue.onSubmittedWorkDone()
  let i = 0
  if (new URLSearchParams(location.search).has('paired')) {
    if (!device || info.backend !== 'webgpu') throw Error('WebGPU is required')
    const adapter = device.adapterInfo ?? (await navigator.gpu.requestAdapter()).info
    const env = { adapter: adapter.vendor + ' ' + adapter.architecture, fallback: adapter.isFallbackAdapter }
    device.addEventListener('uncapturederror', e => console.error(e.error.message))
    // Both pages use bench/scenes/measure.mjs for paired runs.
    window.rival = { info, env, step() {}, draw: () => frame(i++), idle: done, perf: () => ({}) }
    return
  }
  frame(i++); await done()
  const firstFrameMs = performance.now() // from navigation start

  async function run(body, maxFrames, maxMs) {
    const t0 = performance.now(), out = []
    while (out.length < maxFrames && (performance.now() - t0 < maxMs || out.length < 20)) out.push(await body())
    return out
  }
  const stats = xs => {
    const s = [...xs].sort((a, b) => a - b), at = p => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3)
    return { p50: at(0.5), p99: at(0.99), n: s.length }
  }
  const piped = async () => {
    const t = await raf()
    const a = performance.now(); frame(i++)
    return { t, cpu: performance.now() - a }
  }
  await run(piped, 120, 3000) // warm-up
  const p = await run(piped, 600, 6000)
  await done()
  // Serial pass: CPU update + submit + GPU completion, with no frame overlap.
  const serial = await run(async () => { const a = performance.now(); frame(i++); await done(); return performance.now() - a }, 300, 4000)
  const a = await navigator.gpu.requestAdapter() ?? await navigator.gpu.requestAdapter()
  return {
    ...info, firstFrameMs: +firstFrameMs.toFixed(1),
    adapter: { vendor: a.info.vendor, architecture: a.info.architecture, fallback: a.info.isFallbackAdapter },
    frameMs: stats(p.slice(1).map((x, k) => x.t - p[k].t)),
    cpuMs: stats(p.map(x => x.cpu)),
    serialMs: stats(serial),
  }
}
