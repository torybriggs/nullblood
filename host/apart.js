// Compiles pipelines in workers for Safari. WebKit has one queue for each page or worker, and it compiles one pipeline after the other in it:
// 24 shaders of Slumberfell took 5.1 s in the page, and 1.2 s in 8 parts (`docs/research/performance.md`). A worker cannot give a pipeline to the page.
// But the page finds the compiled shader in the cache of the browser, so there it takes about 2 ms.

/** True if this browser needs it. `wish` is `?compile=apart`, `?compile=all` or `?compile=one`. */
export const compilesApart = (vendor, wish) => wish ? wish === 'apart' : vendor.startsWith('Apple')

/** A browser can empty its cache with no word, and a start with no workers is then slow. So a mark counts for one day, in ms. */
const DAY = 24 * 60 * 60 * 1000

/**
 * Remembers a complete start of a game on this device. The next start finds all shaders in the cache of the browser, so it needs no workers.
 * `what` names all that changes a shader: the build, the quality, the values of the debug menu and the browser. A wrong mark makes a start slower, never broken.
 */
export function createMark(game, what, storage = () => localStorage) {
  const key = `nullblood/${game}.shaders`
  return {
    known() {
      try {
        const [time, ...rest] = (storage().getItem(key) ?? '').split(' ')
        const age = Date.now() - Number(time)
        return rest.join(' ') === what && age >= 0 && age < DAY
      } catch { return false } // A private window can refuse the storage.
    },
    keep() { try { storage().setItem(key, `${Date.now()} ${what}`) } catch {} },
  }
}

/** If no worker answers for this number of looks at the clock, each TICK ms, the page compiles the rest itself. A page that is busy does not look. */
const PATIENCE = 10, TICK = 500
/** A worker gets this number of pipelines in advance. The page cannot send the next one while a game builds its world: 1.6 s in Slumberfell. */
const AHEAD = 6
/** What a pipeline can need. */
const PARTS = ['createShaderModule', 'createBindGroupLayout', 'createPipelineLayout']

/** `wish` is the descriptor of the device of the page. Make it early: a worker starts only while the page is free. Gives nothing if there are no workers. */
export function createHelpers(wish, count = Math.min(navigator.hardwareConcurrency || 4, 4)) {
  const texts = new Map() // The method and the descriptor of each part, by its id.
  const jobs = new Map() // For each job that is not ready: the function that ends it.
  const queue = []
  let last = 0, ended = false, full = false, watch, quiet = 0, done = 0, ms = 0, draw = 0, bad = 0

  const workers = [], load = new Map() // The number of pipelines that each worker has now.
  try { for (let i = 0; i < count; i++) workers.push(new Worker(new URL('./compiler.js', import.meta.url))) } catch { return end() }
  for (const worker of workers) {
    load.set(worker, 0)
    worker.postMessage({ wish })
    worker.onmessage = ({ data }) => {
      quiet = 0
      done++
      ms += data.ms
      draw += data.draw ?? 0 // The worker file of an older build, from the offline copy, does not give these two.
      bad += data.bad ?? 0
      jobs.get(data.job)?.()
      jobs.delete(data.job)
      load.set(worker, load.get(worker) - 1)
      next()
    }
    worker.onerror = end
  }

  function next() {
    while (queue.length) {
      const worker = workers.reduce((a, b) => load.get(b) < load.get(a) ? b : a)
      if (load.get(worker) >= AHEAD) break
      load.set(worker, load.get(worker) + 1)
      worker.postMessage(queue.shift())
    }
    if (full && !queue.length) for (const [worker, n] of load) if (!n) { worker.postMessage({ end: true }); load.delete(worker) }
    if (!jobs.size) { clearInterval(watch); watch = undefined }
  }

  /** Adds to `all` the parts that a descriptor names, and their parts. */
  function collect(json, all = {}) {
    for (const [, id] of json.matchAll(/\{"\$":(\d+)\}/g)) if (!all[id] && texts.has(id)) collect((all[id] = texts.get(id))[1], all)
    return all
  }

  /** Stops the workers. Each job ends, so the page compiles the rest itself. */
  function end() {
    ended = true
    clearInterval(watch)
    for (const worker of workers) worker.terminate()
    for (const ready of jobs.values()) ready()
    jobs.clear()
    texts.clear()
    queue.length = 0
  }

  return {
    end,
    /**
     * For the record of a visit. `ms` is the compile time of all workers together: near 0 when the browser had the shaders already.
     * `draw` is the time of their empty draws, and `bad` the number of those that were not valid.
     */
    report: () => ({ workers: count, given: last, done, ms: Math.round(ms), draw: Math.round(draw), bad }),
    /** No new pipeline comes. Each worker frees its GPU device after its last pipeline. */
    close() { full = true; next() },
    /** Tells the helpers about each new object. */
    learn(id, method, json) { if (!ended && PARTS.includes(method)) texts.set(`${id}`, [method, json]) },
    /** Starts a pipeline. The answer is a function that waits for it, or nothing if the workers take no more work. */
    start(method, json) {
      if (ended || full) return
      const job = ++last
      const ready = new Promise((then) => jobs.set(job, then))
      queue.push({ job, method, json, texts: collect(json) })
      next()
      watch ??= setInterval(() => { if (++quiet >= PATIENCE) end() }, TICK)
      return () => ready
    },
  }
}
