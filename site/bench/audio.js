// The CPU cost of the synth, without a touch: this page renders sound as fast as it can and plays none.
import { round } from './game.js'

const RATE = 48000, QUANTUM = 128, SECONDS = 4
const HITS = ['impact-wood', 'impact-metal', 'impact-stone', 'impact-glass', 'explosion', 'laser', 'pickup', 'whoosh']

export async function audio() {
  const { instance: { exports: e } } = await WebAssembly.instantiateStreaming(fetch('/labaudio/synth.wasm'), { env: {} })
  e.__wasm_call_ctors?.()
  const at = e.blood_alloc(QUANTUM * 8, 16) >>> 0
  const synth = e.nullblood_audio_open(1)
  const play = (name, amount, volume) => {
    const { written } = new TextEncoder().encodeInto(name, new Uint8Array(e.memory.buffer, at, 64))
    e.nullblood_audio_try(synth, at, written, amount, volume, 1, 0)
  }
  /** `each(i)` runs before each block. The answer is the part of real time that the sound needs. */
  const run = async (each) => {
    const blocks = SECONDS * RATE / QUANTUM, slow = []
    let ms = 0, layers = 0
    for (let i = 0; i < blocks + 200; i++) {
      each(i)
      const from = performance.now()
      e.nullblood_audio_render(synth, at, QUANTUM, at + QUANTUM * 4, QUANTUM)
      const took = performance.now() - from
      layers += e.nullblood_audio_busy(synth)
      if (i >= 200) { ms += took; slow.push(took) } else layers = 0 // The first blocks let the compiler finish.
      if (i % 150 === 149) await new Promise((resolve) => setTimeout(resolve))
    }
    return { load: round(ms / (SECONDS * 1000) * 100), layers: round(layers / blocks), maxMs: round(Math.max(...slow)) }
  }
  const music = await run((i) => { if (i === 0) e.nullblood_audio_song(synth, 2, 1) })
  e.nullblood_audio_song(synth, 0, 0)
  // Eight new sounds each 53 ms keep all 160 layers in use.
  const full = await run((i) => { if (i % 20 === 0) for (const [k, name] of HITS.entries()) play(name, k / 8, 0.2) })
  return { data: { blockMs: round(QUANTUM / RATE * 1000), music, full } }
}
