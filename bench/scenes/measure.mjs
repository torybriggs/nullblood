// Runs in the game page. One fixed step per draw. See docs/targets.md.
// `limit`: the longest time of a sample phase in ms.
export async function measure({ events, firstOnly, passStart, limit = 6000 }) {
  const nullblood = window.rival ?? window.nullblood
  if (nullblood.env.fallback !== false) throw Error('a hardware WebGPU adapter is required')
  let tick = 0, index = 0, stepTimes = []
  function frame() {
    const from = performance.now()
    if (events[index]?.[0] === tick) {
      const input = []
      while (events[index]?.[0] === tick) input.push(events[index++].slice(1))
      nullblood.step(1, input)
    } else nullblood.step(1)
    stepTimes.push(performance.now() - from)
    nullblood.draw()
    tick++
  }
  frame()
  await nullblood.idle()
  const firstFrameMs = performance.now()
  if (firstOnly) return firstFrameMs
  if (!passStart && window.benchPhase) await window.benchPhase('warm-up')
  const files = performance.getEntriesByType('resource').map(r => new URL(r.name).pathname.split('/').pop())
    .filter(name => /\.(js|wasm)$/.test(name))
  const pct = list => {
    const sorted = list.sort((a, b) => a - b)
    const at = p => +sorted[Math.floor(p * sorted.length)].toFixed(5)
    return { n: list.length, p50: at(0.50), p99: at(0.99), max: +sorted.at(-1).toFixed(5) }
  }
  const measureStep = () => {
    let least = Infinity
    for (let i = 0; i < 64; i++) {
      const a = performance.now()
      let b
      do { b = performance.now() } while (a === b)
      least = Math.min(least, b - a)
    }
    return +least.toFixed(6)
  }
  const timerStepMs = measureStep()
  async function phase(count, longest, body) {
    const start = performance.now()
    let i = 0
    while (i < count && performance.now() - start < longest) { await body(); i++ }
    if (i < 20) throw Error('fewer than 20 frames')
    return i
  }
  const raf = () => new Promise(requestAnimationFrame)
  await phase(120, 3000, async () => { await raf(); frame() })
  await nullblood.idle()
  if (!passStart && window.benchPhase) await window.benchPhase('samples')
  const first = window.rival ? undefined : nullblood.state() // Before `start`, because the text of the state uses the heap.
  const asked = (perf) => perf.heapAskedBytes ?? perf.heapBytes // An old build has the old name.
  const start = nullblood.perf(), before = performance.memory?.usedJSHeapSize
  const frameTimes = [], cpuTimes = []
  stepTimes = []
  let last = await raf()
  let frames
  if (passStart) {
    // The paired scenes set their mode in tick one. Match the first serial tick.
    if (events[index]?.[0] < passStart || tick > passStart) throw Error('cannot match the serial start')
    nullblood.step(passStart - tick)
    tick = passStart
  } else {
    frames = await phase(600, limit, async () => {
      const now = await raf()
      const t = performance.now()
      frame()
      cpuTimes.push(performance.now() - t)
      frameTimes.push(now - last)
      last = now
    })
  }
  const stepMs = passStart ? undefined : pct(stepTimes)
  const end = nullblood.perf(), after = performance.memory?.usedJSHeapSize
  await nullblood.idle()
  // On Apple GPUs, passes overlap. Keep the span and the contribution of each pass.
  // Timer results are asynchronous. Only a fresh object contributes a sample.
  const serial = [], passes = Object.create(null)
  let previous = nullblood.perf().gpuMs
  await phase(600, limit, async () => {
    const a = performance.now()
    frame()
    await nullblood.idle()
    serial.push(performance.now() - a)
    const { gpuMs } = nullblood.perf()
    if (gpuMs !== previous) {
      for (const [label, value] of Object.entries(gpuMs)) (passes[label] ??= []).push(value)
      previous = gpuMs
    }
  })
  const gpuPassMs = Object.fromEntries(Object.entries(passes).map(([k, times]) => [k, pct(times)]))
  if (passStart) return { gpuPassMs, timedSerialMs: pct(serial) }
  if (window.rival) return {
    ...nullblood.info, adapter: nullblood.env.adapter, timerStepMs, ticks: tick,
    frameMs: pct(frameTimes), cpuMs: pct(cpuTimes), serialMs: pct(serial),
  }
  const stateHash = nullblood.hash(), state = nullblood.state()
  const t = performance.now()
  const png = await nullblood.capture()
  const screenshotMs = performance.now() - t
  if (!png.startsWith('data:image/png;base64,')) throw Error('capture failed')
  return {
    files, renderScale: nullblood.perf().renderScale, firstFrameMs, timerStepMs, screenshotMs, adapter: nullblood.env.adapter,
    ticks: tick, stateHash, first, state, alive: state.alive, gpuMemory: window.gpuMemory?.now(), stepMs, frameMs: pct(frameTimes), cpuMs: pct(cpuTimes), serialMs: pct(serial),
    gpuPassMs,
    heapGrowthBytesPerFrame: { wasm: (end.memory - start.memory) / frames, js: before ? (after - before) / frames : undefined },
    allocBytesPerFrame: { wasm: (asked(end) - asked(start)) / frames },
  }
}
