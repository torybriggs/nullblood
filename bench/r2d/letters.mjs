// The cost of letters that the host draws, in headless Chrome: for each new language of labtext, the time of the first picture, of the pictures that
// put its letters on the sheet, and of a picture later.
// node bench/r2d/letters.mjs   (build labtext first)
import { openGame } from '../../tools/lib/browser.mjs'

const { browser, page } = await openGame('labtext', { query: 'seed=1&paused&telemetry=0', size: [390, 700] })
try {
  const rows = await page.evaluate(async () => {
    const tick = (ms = 30) => new Promise((done) => setTimeout(done, ms))
    const draw = () => { const from = performance.now(); nullblood.draw(0); return performance.now() - from }
    const { drawLetters } = await import('./letters.js')
    const rows = []
    for (let i = 1; i < 25; i++) {
      nullblood.key('ArrowRight', true); nullblood.step(2); nullblood.key('ArrowRight', false); nullblood.step(40)
      const ask = draw(); await tick()
      const takes = []
      for (let k = 0; k < 40; k++) { takes.push(draw()); await tick(1) }
      const known = Math.min(...Array.from({ length: 20 }, draw)), work = takes.filter((ms) => ms > known + 0.3)
      rows.push({ language: i % 24, askMs: +ask.toFixed(2), pictures: work.length, mostMs: +Math.max(...takes).toFixed(2), allMs: +work.reduce((a, b) => a + b, 0).toFixed(1), laterMs: +known.toFixed(3) })
    }
    const time = async (language, text, each) => {
      const all = each ? [...text] : text.split(' '), from = performance.now()
      for (const one of all) await drawLetters(`${language}\t\t\t${one}`, 61.6, 17, console.error)
      return `${language}: ${((performance.now() - from) / all.length).toFixed(3)} ms for each of ${all.length}`
    }
    return { rows, browser: [await time('ja', '夜は長く道寒かった誰窓辺灯りを残してくれた', true), await time('ar', 'كان الليل طويلًا وكان الطريق باردًا ترك أحدهم مصباحًا'), await time('hi', 'रात लंबी थी और रास्ता ठंडा किसी ने खिड़की में एक')] }
  })
  console.table(rows.rows)
  console.log(rows.browser.join('\n'))
} finally { await browser.close() }
