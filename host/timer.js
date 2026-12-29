// GPU time of each pass, by label. It does nothing if the device has no `timestamp-query`.
//
// Passes overlap on a tile GPU: the vertex work of one runs during the pixel work of another. So the
// sum of the durations can be much more than the frame. `gpuMs` has `total` (first start to last end)
// and, for each label, the time by which its passes move the latest end forward. `wait` is the time in which
// no pass runs, for example while the GPU does the work of another program. All labels and `wait` add up to `total`.
// `gpuRawMs` has the sum of the durations. Both are of one frame, the latest one. `mean` is for a window of frames.

const MAX_PASSES = 64

/** `mark` runs when a read of the times ends. */
export function createTimer(device, enabled, mark) {
  let latest = { gpuMs: {}, gpuRawMs: {} }
  let sums = {}, frames = 0
  const times = () => latest
  /** The mean `gpuMs` of the frames since the last call, and how many there were. A pass that did not run in a frame counts as 0 there. */
  function mean() {
    const result = { n: frames, ms: Object.fromEntries(Object.entries(sums).map(([name, sum]) => [name, Math.round(sum / frames * 1000) / 1000])) }
    sums = {}
    frames = 0
    return result
  }
  if (!enabled || !device.features?.has('timestamp-query')) return { times, mean, next() {}, resolve() {}, read() {} }

  const querySet = device.createQuerySet({ type: 'timestamp', count: MAX_PASSES * 2 })
  const size = MAX_PASSES * 16
  const resolved = device.createBuffer({ label: 'pass times', size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC })
  const readable = device.createBuffer({ label: 'pass times read', size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
  const writes = Array.from({ length: MAX_PASSES }, (_, i) => ({
    querySet, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1,
  }))
  let labels = []
  let busy = false // One read at a time. The frames between two reads have no times.
  const seen = new BigUint64Array(MAX_PASSES * 2)

  return {
    times,
    mean,
    next(label) {
      if (busy || labels.length === MAX_PASSES) return undefined
      labels.push(label)
      return writes[labels.length - 1]
    },
    resolve(encoder) {
      if (busy || !labels.length) return
      encoder.resolveQuerySet(querySet, 0, labels.length * 2, resolved, 0)
      encoder.copyBufferToBuffer(resolved, 0, readable, 0, labels.length * 16)
    },
    read() {
      if (busy || !labels.length) return
      busy = true
      const names = labels
      labels = []
      readable.mapAsync(GPUMapMode.READ).then(() => {
        if (readable.mapState === 'unmapped') return // The device is destroyed since then.
        const t = new BigUint64Array(readable.getMappedRange()).slice(0, names.length * 2)
        readable.unmap()
        // WebKit writes no times for a pass with no work, so the times of an older frame stay there. Such a pass does not count.
        const ran = names.map((_, i) => i).filter((i) => t[i * 2] !== seen[i * 2] || t[i * 2 + 1] !== seen[i * 2 + 1])
        seen.set(t)
        latest = summarize(ran.map((i) => names[i]), ran.flatMap((i) => [t[i * 2], t[i * 2 + 1]]).map((ns) => Number(ns - t[ran[0] * 2]) / 1e6))
        for (const [name, ms] of Object.entries(latest.gpuMs)) sums[name] = (sums[name] ?? 0) + ms
        frames++
        mark('readback')
        busy = false
      }, () => {})
    },
  }
}

/** `at` has the start and the end of each pass in ms, in the order of `names`. */
export function summarize(names, at) {
  if (!names.length) return { gpuMs: { total: 0, wait: 0 }, gpuRawMs: {} }
  const first = Math.min(...at.filter((_, i) => i % 2 === 0))
  const gpuMs = { total: 0, wait: 0 }, gpuRawMs = {}
  let latest = first
  const order = names.map((_, i) => i).sort((a, b) => at[a * 2] - at[b * 2]) // A pass can start before the one in front of it.
  for (const i of order) { // Passes with the same label count together.
    const name = names[i], start = at[i * 2], end = at[i * 2 + 1]
    gpuRawMs[name] = (gpuRawMs[name] ?? 0) + end - start
    gpuMs.wait += Math.max(0, start - latest)
    gpuMs[name] = (gpuMs[name] ?? 0) + Math.max(0, end - Math.max(start, latest))
    latest = Math.max(latest, end)
  }
  gpuMs.total = latest - first
  return { gpuMs, gpuRawMs }
}
