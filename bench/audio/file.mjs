// Sound files in headless Chrome: the time from the first touch to the first sample, and what the arrival of a file does to the audio thread.
// node bench/audio/file.mjs   (build labrain first)
import { openGame } from '../../tools/lib/browser.mjs'

const { browser, page } = await openGame('labrain', { query: 'seed=1&telemetry=0', size: [640, 360] })
const wait = (ms) => page.waitForTimeout(ms)
const measure = () => page.evaluate(() => nullblood.audio.measure())
try {
  await wait(500)
  const files = []
  page.on('response', (r) => { if (r.url().includes('/assets/')) files.push([r.url().split('/').pop(), r.status()]) })
  await page.keyboard.press('Space') // The first touch starts the audio, the two files and the record.
  const from = Date.now()
  let first
  while (!first && Date.now() - from < 10000) { const m = await measure(); if (m.peak > 0.01) first = Date.now() - from; await wait(20) }
  console.log('files', JSON.stringify(files), 'first sound after', first, 'ms')
  await wait(3000)
  console.log('3 s while the files come', await measure())
  await wait(5000)
  console.log('5 s of rain and song    ', await measure())
  // How the browser decodes the two files: the length shows if it cuts the start that the encoder adds.
  for (const file of ['rain.m4a', 'nocturne.m4a']) {
    console.log(file, await page.evaluate(async (file) => {
      const bytes = await (await fetch(`assets/${file}`)).arrayBuffer(), from = performance.now()
      const s = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes)
      return { seconds: s.duration, decodeMs: Math.round(performance.now() - from), memoryMb: +(s.length * 2 * s.numberOfChannels / 2 ** 20).toFixed(1) }
    }, file))
  }
  if (!first || files.some(([, status]) => status !== 200)) process.exitCode = 1
} finally { await browser.close() }
