// The cost of the synth in Node: time for each block of 128 samples (2,667 us of sound).
// node bench/audio/cost.mjs   (build labaudio first)
import { openSynth } from '../../tools/lib/sound.mjs'

const NAMES = ['impact-wood', 'impact-metal', 'impact-stone', 'impact-glass', 'explosion', 'laser', 'pickup', 'whoosh']
const quantile = (a, q) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)]
const rows = {}
async function run(label, begin, seconds = 0.4) {
  const all = []
  let busy = 0, memory = 0
  for (let round = 0; round < 12; round++) {
    const synth = await openSynth('labaudio', round + 1)
    for (let i = 0; i < 400; i++) synth.render(128) // Lets the browser engine finish its compiler work.
    begin(synth, round)
    for (let i = 0; i < seconds * 375; i++) {
      const from = performance.now()
      synth.render(128)
      const us = (performance.now() - from) * 1000
      if (round > 1) all.push(us)
      busy = Math.max(busy, synth.busy())
    }
    memory = synth.memory()
  }
  rows[label] = { layers: busy, 'median us': +quantile(all, 0.5).toFixed(0), 'p99 us': +quantile(all, 0.99).toFixed(0), 'max us': +Math.max(...all).toFixed(0), 'load %': +(quantile(all, 0.5) / 26.67).toFixed(1), 'memory MB': +(memory / 2 ** 20).toFixed(1) }
}
await run('silence', () => {})
await run('8 sounds', (s) => NAMES.forEach((n) => s.play(n)))
await run('32 sounds', (s) => { for (let i = 0; i < 32; i++) s.play(NAMES[i % 8], i / 32, 0.3) }, 0.15)
await run('32 modal hits', (s) => { for (let i = 0; i < 32; i++) s.play('impact-metal', i / 32, 0.3) }, 0.15)
await run('music, full', (s) => s.song(2, 1), 4)
console.table(rows)
