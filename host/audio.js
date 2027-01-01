// Audio output. The page sends command bytes; the audio thread runs `synth.wasm` and makes the
// samples there. So a slow frame on the page cannot stop the sound.
// This one file is the page side and the audio thread side.

const QUANTUM = 128
/** Frames in one part of a sound file. `engine/audio/tape.blood` has the same number. */
export const PART = 32768

/** One part of a sound file for `nullblood_audio_give`: 16-bit samples with the channels in turns. `sides` are arrays from -1 to 1. */
export function samples(sides, at) {
  const count = Math.min(PART, sides[0].length - at), n = sides.length, out = new Int16Array(count * n)
  for (let c = 0; c < n; c++) for (let i = 0; i < count; i++) out[i * n + c] = Math.max(-32768, Math.min(32767, Math.round(sides[c][at + i] * 32768)))
  return out
}

/**
 * `send(state, cues)` is the `sound` callback of `loadGame`. Audio starts at the first touch, click or key.
 * `came(id)` gets the number of each sound file that is here in full. `folder` has the files of the game.
 */
export function createAudio(fail, came = () => {}, folder = 'assets') {
  let wasm // The promise of the synth module.
  // A failed load is not kept, so the next touch tries again.
  const load = () => (wasm ??= fetch(new URL('synth.wasm', import.meta.url)).then((r) => { if (!r.ok) throw Error(`synth.wasm: status ${r.status}`); return r.arrayBuffer() }).catch((e) => { wasm = undefined; throw e }))
  let context, node, volume
  let prepared // The promise of the audio thread with the synth.
  let touched = false // Only a person starts the sound.
  let muted = false
  let ready = false // The synth is there and the browser lets it play.
  let early = [] // Commands from before that.
  let stats = {}
  let queue = Promise.resolve() // Sound files come one after the other, in the order in which the game asks. So the first ones are here early on a slow network.
  let waiting // Resolves the next `measure`.
  let closed = false // The player left the page.

  const state = () => touched && context ? context.state : 'off'

  const send = (state, cues) => {
    // While the phone holds the sound back, single sounds are lost. They would all play at the return.
    // But the sounds of the first touch wait for the start.
    if (context?.state !== 'running' && (ready || !touched)) cues = new Uint8Array()
    if (!state.length && !cues.length) return
    const message = { state, cues, at: Date.now() }
    if (ready) node.port.postMessage(message); else early.push(message)
  }

  const flush = () => {
    if (ready || !touched || !node || context.state !== 'running') return
    ready = true
    for (const { state, cues, at } of early) node.port.postMessage({ state, cues: Date.now() - at < 700 ? cues : new Uint8Array(), at: Date.now() })
    early = []
  }

  /**
   * Makes all that the sound needs, but no sound. The first context of a page can hold it for 0.2 s (Chrome on a Mac), so the page
   * calls this while the game downloads, and the first touch only wakes the sound. A failure is not kept: the next touch tries again.
   */
  const prepare = () => (prepared ??= make().catch((e) => {
    context?.close().catch(() => {})
    prepared = context = node = undefined
    throw e
  }))

  // A blob, because the capture tools serve files to the page but not to an audio thread.
  async function code(mine) {
    const url = URL.createObjectURL(await (await fetch(import.meta.url)).blob())
    try { if (!closed) await mine.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
  }

  async function make() {
    if (closed) return
    // With 'playback' the silent switch of an iPhone does not stop the sound of the game.
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
    const mine = context = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }) // A second try has its own.
    // A browser that permits sound with no touch starts by itself. The sound still waits for the player.
    context.onstatechange = () => { if (!touched && mine.state === 'running') mine.suspend(); else flush() }
    const [synth] = await Promise.all([load(), code(mine)])
    if (closed) return
    node = new AudioWorkletNode(mine, 'nullblood-synth', {
      numberOfInputs: 0, outputChannelCount: [2], processorOptions: { wasm: synth, seed: Math.random() * 2 ** 32 >>> 0 },
    })
    node.onprocessorerror = () => fail('The audio thread stopped')
    node.port.onmessage = ({ data }) => {
      if (data.error) fail(data.error)
      else if (data.came) came(data.came)
      else if (data.want) queue = queue.then(() => give(data.want)).catch((e) => { fail(`assets/${data.want}: ${e.message}`); lose(data.want) })
      else { stats = data; waiting?.(data) }
    }
    volume = new GainNode(context, { gain: muted ? 0 : 1 })
    node.connect(volume).connect(context.destination)
    flush()
  }

  async function start() {
    if (closed) return
    touched = true
    const made = prepare()
    // `resume` must be in the same call as the touch on iOS. Before `ready`, a stop from the title can still be on its way.
    await Promise.all([made, (!ready || context?.state !== 'running') && context?.resume()])
    flush()
  }

  /** Gets a sound file, and sends its samples to the synth in small parts: a full song in one message stops the sound for a moment. */
  async function give(name) {
    const answer = await fetch(`${folder}/${name}`)
    if (!answer.ok) throw Error(`status ${answer.status}`)
    const sound = await context.decodeAudioData(await answer.arrayBuffer())
    const rate = sound.sampleRate, frames = sound.length, sides = Array.from({ length: Math.min(sound.numberOfChannels, 2) }, (_, i) => sound.getChannelData(i))
    for (let at = 0; at < frames && !closed; at += PART) {
      node.port.postMessage({ file: name, rate, channels: sides.length, frames, samples: samples(sides, at) })
      await new Promise((next) => setTimeout(next))
    }
  }

  /** Tells the synth that a file does not come, so the game can ask again. */
  const lose = (name) => node.port.postMessage({ file: name, rate: 0, channels: 0, frames: 0, samples: new Int16Array(1) })

  const wake = () => { start().catch((e) => fail(`Audio: ${e.message}`)) }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, wake, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => {
    if (!touched || !context || closed) return
    if (document.hidden) context.suspend()
    else context.resume().catch(() => {}) // iOS can refuse this until the next touch.
  })

  /**
   * Numbers of the audio thread since the last call: `gaps` are blocks that it did not make in time,
   * `jumps` are steps in the signal, `busy` is the most layers, `postMs` is the longest way of a sound command,
   * `load` is the part of the time of the audio thread that the synth uses, in percent. `bytes` is the memory of the synth with its files.
   */
  async function measure() {
    if (!node || !touched) return { state: 'off' }
    const answer = new Promise((resolve) => { waiting = resolve })
    node.port.postMessage({ measure: true })
    await answer
    const { workMs, ...rest } = stats
    return { state: state(), load: workMs / (rest.blocks * QUANTUM / 48) * 100, baseMs: context.baseLatency * 1000, outputMs: (context.outputLatency ?? 0) * 1000, ...rest }
  }
  let latest

  return {
    send,
    start,
    prepare,
    /** Stops the sound of the previous run and removes its commands. */
    reset() { early = []; node?.port.postMessage({ reset: true }) },
    /** `running`, `suspended`, `interrupted` (iOS) or `off`. */
    state,
    /** Turns the sound off or on, without a click. */
    mute(off) { muted = off; volume?.gain.setTargetAtTime(off ? 0 : 1, context.currentTime, 0.02) },
    /** Gives back the audio thread. No sound starts after this. */
    close() { closed = true; context?.close() },
    measure,
    /** The numbers of the time between the last two calls, for the session record. */
    latest() { measure().then((numbers) => { latest = numbers }); return latest ?? { state: state() } },
  }
}

if (globalThis.AudioWorkletProcessor) {
  class Synth extends AudioWorkletProcessor {
    constructor({ processorOptions: { wasm, seed } }) {
      super()
      const module = new WebAssembly.Module(wasm)
      const env = Object.fromEntries(WebAssembly.Module.imports(module).map((i) => [i.name, () => 0]))
      this.e = new WebAssembly.Instance(module, { env }).exports
      this.e.__wasm_call_ctors?.()
      this.synth = this.e.nullblood_audio_open(seed)
      this.left = this.e.blood_alloc(QUANTUM * 8, 16) >>> 0
      this.right = this.left + QUANTUM * 4
      this.clear()
      this.port.onmessage = ({ data }) => this.guard(() => {
        if (data.measure) { this.port.postMessage({ ...this.stats, bytes: this.e.memory.buffer.byteLength }); this.clear(); return }
        if (data.file) { this.give(data); return }
        if (data.reset) { if (!this.dead) this.e.nullblood_audio_reset(this.synth); return }
        this.feed(data.state)
        this.feed(data.cues)
        if (data.cues.length) this.stats.postMs = Math.max(this.stats.postMs, Date.now() - data.at)
      })
    }

    clear() { this.stats = { blocks: 0, gaps: 0, workMs: 0, busy: 0, postMs: 0, peak: 0, jumps: 0 } }

    guard(fn) {
      try { fn() } catch (error) {
        this.dead = true
        this.port.postMessage({ error: `Audio thread: ${error.message}` })
      }
    }

    feed(bytes) {
      if (!bytes.length || this.dead) return
      const at = this.e.blood_alloc(bytes.length, 16) >>> 0
      new Uint8Array(this.e.memory.buffer, at).set(bytes)
      this.e.nullblood_audio_feed(this.synth, at, bytes.length)
      this.e.blood_free(at, bytes.length)
      for (let size; (size = this.e.nullblood_audio_wanted(this.synth, this.left, QUANTUM * 8));) this.port.postMessage({ want: this.text(size) })
      this.tell()
    }

    /** The files that are here now. */
    tell() { for (let id; (id = this.e.nullblood_audio_arrived(this.synth) >>> 0);) this.port.postMessage({ came: id }) }

    // An audio thread has no TextDecoder, so the name of a file has plain letters only.
    text(size) { return String.fromCharCode(...new Uint8Array(this.e.memory.buffer, this.left, size)) }

    give({ file, rate, channels, frames, samples }) {
      if (this.dead) return
      const name = this.e.blood_alloc(file.length, 16) >>> 0, at = this.e.blood_alloc(samples.byteLength, 16) >>> 0
      new Uint8Array(this.e.memory.buffer, name).set(Array.from(file, (c) => c.charCodeAt(0)))
      new Int16Array(this.e.memory.buffer, at).set(samples)
      this.e.nullblood_audio_give(this.synth, name, file.length, rate, channels, frames, at, samples.length)
      this.e.blood_free(name, file.length)
      this.e.blood_free(at, samples.byteLength)
      this.tell()
    }

    process(_, [[left, right]]) {
      if (this.dead) return false
      this.guard(() => {
        const s = this.stats
        // The browser skips blocks when the audio thread is late.
        if (this.next && currentFrame !== this.next) s.gaps++
        this.next = currentFrame + left.length
        // The clock has steps of 1 ms, but the sum over many blocks is correct.
        const from = Date.now()
        this.e.nullblood_audio_render(this.synth, this.left, left.length, this.right, left.length)
        s.workMs += Date.now() - from
        if (this.view?.buffer !== this.e.memory.buffer) this.view = new Float32Array(this.e.memory.buffer, this.left, QUANTUM * 2)
        left.set(this.view.subarray(0, left.length))
        right.set(this.view.subarray(QUANTUM, QUANTUM + right.length))
        this.count(left)
      })
      return true
    }

    /** Finds the peak and steps in the signal. */
    count(left) {
      const s = this.stats
      s.blocks++
      s.busy = Math.max(s.busy, this.e.nullblood_audio_busy(this.synth))
      for (let i = 0; i < left.length; i++) {
        const x = left[i]
        if (Math.abs(x) > s.peak) s.peak = Math.abs(x)
        if (Math.abs(x - 2 * this.x1 + this.x2) > 0.6) s.jumps++
        this.x2 = this.x1
        this.x1 = x
      }
    }
  }
  Synth.prototype.x1 = Synth.prototype.x2 = 0
  registerProcessor('nullblood-synth', Synth)
}
