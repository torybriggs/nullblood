// The audio thread in headless Chrome: delay from a key to the sound, and what a slow frame does.
// node bench/audio/live.mjs   (build labaudio first)
import { openGame } from '../../tools/lib/browser.mjs'

const { browser, page } = await openGame('labaudio', { query: 'seed=1&telemetry=0', size: [640, 360] })
const wait = (ms) => page.waitForTimeout(ms)
try {
  // The first touch of a visit must make its sound.
  await wait(500)
  await page.keyboard.press('Space')
  await wait(500)
  const first = await page.evaluate(() => nullblood.audio.measure())
  console.log('first touch', first.peak > 0.02 ? 'ok' : 'NO SOUND', first.peak)
  if (!(first.peak > 0.02)) process.exitCode = 1
  await page.keyboard.press('Enter') // The first key starts the audio, and Enter starts a song.
  await wait(1500)
  await page.evaluate(() => nullblood.audio.measure())
  await wait(2000)
  console.log('music, 2 s              ', await page.evaluate(() => nullblood.audio.measure()))
  for (const ms of [100, 300, 1000]) {
    await page.evaluate((ms) => { const end = performance.now() + ms; while (performance.now() < end); }, ms)
    await wait(500)
    console.log(`page blocked for ${ms} ms`, await page.evaluate(() => nullblood.audio.measure()))
  }
  // The button "32 sounds" keeps the synth full.
  const press = () => page.mouse.click(640 * 0.393, 360 * 0.908)
  await press()
  await wait(1000)
  await page.evaluate(() => nullblood.audio.measure())
  await wait(5000)
  console.log('32 sounds and music, 5 s', await page.evaluate(() => nullblood.audio.measure()))
  await press()
  await wait(1500)
  // Hide and show, as with another app on the phone.
  const show = (hidden) => page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await show(true)
  await wait(300)
  const away = await page.evaluate(() => nullblood.audio.state())
  await show(false)
  await wait(300)
  console.log('away', away, 'back', await page.evaluate(() => nullblood.audio.state()))
  const delays = []
  for (let i = 0; i < 12; i++) {
    delays.push(await page.evaluate(async () => {
      const { measure, send } = nullblood.audio
      return new Promise((done) => {
        requestAnimationFrame(async () => {
          await measure()
          dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
          setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })), 50)
          setTimeout(async () => done(await measure()), 250)
        })
      })
    }))
    await wait(250)
  }
  const list = (key) => delays.map((d) => d[key]).sort((a, b) => a - b)
  for (const key of ['postMs', 'baseMs', 'outputMs']) console.log(key, 'median', list(key)[6], 'max', list(key)[11])
  console.log('errors', await page.evaluate(() => nullblood.errors), await page.evaluate(() => nullblood.state()))
} finally { await browser.close() }
