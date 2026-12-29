#!/usr/bin/env node
// Makes the results page: node bench/afterglow/report.mjs [--phone <run or its folder>] [--pictures high]
// The numbers come from result.json, the pictures from the last run of compare.mjs, and the phone from a run of /bench/.
// Result: dist/afterglow-bench/index.html. One file, with nothing from another place.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { root } from '../../tools/lib/files.mjs'
import { folder } from '../../tools/lib/telemetry.mjs'
import { PLACES } from '../../site/bench/rivals.js'
import { bytes, read, STEPS } from './tables.mjs'

const { values: o } = args(import.meta.url, { options: { phone: { type: 'string' }, pictures: { type: 'string', default: 'high' }, result: { type: 'string', default: join(root, 'bench/afterglow/result.json') } } })
const data = JSON.parse(readFileSync(o.result, 'utf8'))
const cases = read(data).filter((c) => c.original && c.port).sort((a, b) => STEPS.indexOf(a.quality) - STEPS.indexOf(b.quality))
const titleCase = (s) => s[0].toUpperCase() + s.slice(1)
const places = Object.fromEntries(PLACES.map((p) => [p.id, p.name]))

/** A group of bar pairs with one scale. `rows`: [label, original, port, note]. Less is better in all of them. */
const charts = []
/** The one step where the two games do not draw the same kind of picture. */
const MEDIUM = 'At Medium the original has no bloom, and the port has it.'
/** How each game draws one case: the size of its 3D picture and its soft edges. */
const drawing = (label, a, b) => (!a?.edges || !b?.edges ? '' : a.drawn ? `${label}3D picture: original ${a.drawn.join(' x ')} with ${a.edges}, port ${b.drawn.join(' x ')} with ${b.edges}.` : `${label}Soft edges: original ${a.edges}, port ${b.edges}.`)
const chart = (section, title, unit, digits, rows, note = '', neutral = false) => { if (rows.length) charts.push({ section, title, unit, digits, rows, note, neutral }) }

if (o.phone) {
  const path = existsSync(o.phone) ? o.phone : join(folder, o.phone)
  const rows = readFileSync(join(path, 'events.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((r) => r.step === 'versus' && r.data?.places)
  const phone = /iPhone/.test(rows[0]?.agent) ? 'Phone' : 'Test of the phone page on the Mac'
  for (const { quality, data: d } of rows.filter((r) => r.data.versus === 'pictures')) {
    chart(phone, `Time for one picture, ${titleCase(quality)}`, 'ms', 2, Object.entries(d.places).map(([id, p]) => [places[id], p.original.pictureMs, p.port.pictureMs]), `Canvas ${d.width} x ${d.height} for both games. ${!d.drawn && !d.edges && quality === 'medium' ? 'The 3D picture of the port was smaller than its canvas in this older run.' : ''}${drawing('', { edges: d.edges?.original, drawn: d.drawn?.original }, { edges: d.edges?.port, drawn: d.drawn?.port })}${quality === 'medium' ? ` ${MEDIUM}` : ''}`)
  }
  const live = rows.filter((r) => r.data.versus === 'live'), rides = (name) => live.filter((r) => r.data.game === name).map((r) => r.data)
  const [a, b] = [rides('original'), rides('port')]
  if (a.length && a.length === b.length) {
    const look = (d) => `${titleCase(d[0].look.step)}, 3D picture ${d[0].drawn?.join(' x ') ?? 'of unknown size'}`
    const note = `Each game selects its own look on the phone. Original: ${look(a)}. Port: ${look(b)}.`
    chart(phone, 'Time between two pictures in a ride, slowest 1 %', 'ms', 1, a.map((x, i) => [`Ride ${i + 1}`, x.all.p99, b[i].all.p99]), `${note} 16.7 ms is 60 pictures in a second.`)
    chart(phone, 'Late pictures in a ride', '', 0, a.map((x, i) => [`Ride ${i + 1}`, x.all.late, b[i].all.late]), `Of about ${a[0].all.n} pictures in each ride.`)
  }
}

const label = (c) => `${titleCase(c.quality)}${c.size === '2560x1440' ? '' : `, ${c.size.replace('x', ' x ')}`}`
for (const [browser, name] of [['safari', 'Mac, Safari'], ['chrome', 'Mac, Chrome'], ['slow', 'Weak laptop, imitation: main thread 4 times as slow'], ['software', 'Weak laptop, imitation: the processor draws']]) {
  const list = cases.filter((c) => c.browser === browser)
  const each = (key) => list.map((c) => [label(c), c.original.mean(key), c.port.mean(key)])
  const weak = ['slow', 'software'].includes(browser)
  const count = list[0]?.port.rows.length
  chart(name, `Time for one picture, ${count === 1 ? 'one place' : `mean of ${count} places`}`, 'ms', 2, each('pictureMs'), [...list.map((c) => drawing(`${titleCase(c.quality)}, `, c.original, c.port)), list.some((c) => c.quality === 'medium') ? MEDIUM : ''].filter(Boolean).join(' '))
  if (count > 1) chart(name, 'Time for one picture, worst place', 'ms', 2, list.map((c) => {
    const [a, b] = [c.original.worst('pictureMs'), c.port.worst('pictureMs')]
    return [label(c), a.pictureMs, b.pictureMs, a.place === b.place ? places[a.place] : `${places[a.place]} and ${places[b.place]}`]
  }), 'The worst place of each game.')
  chart(name, 'Time for one full frame of the ride', 'ms', 2, each('rideMs'), 'Two steps of the ride, all updates and the picture.')
  if (weak) {
    chart(name, 'Main thread for one frame', 'ms', 2, each('cpuMs'), browser === 'slow' ? 'This is not a real laptop. The graphics card and the other threads keep their speed.' : 'This is not a real laptop. The fast processor of the Mac does all drawing.')
    continue
  }
  if (browser === 'chrome') {
    chart(name, 'Processor time of all Chrome processes for one frame', 'ms', 2, each('processesMs'), 'This number moves by about 30 % between runs.')
    chart(name, 'Triangles in one frame', '', 0, each('triangles'), 'More triangles are more detail, not a loss.', true)
    chart(name, 'Draw calls in one frame', '', 0, each('calls'))
  }
  chart(name, 'Memory on the graphics card', 'MB', 0, list.map((c) => [label(c), c.original.gpuMemoryMB, c.port.gpuMemoryMB]), 'What each game asks for. The browser can use more.')
}
if (data.start?.original && data.start.port) {
  const { original: a, port: b } = data.start
  chart('Start', 'Download, Brotli', 'kB', 0, [['All files', bytes(a.files) / 1000, bytes(b.files) / 1000]])
  chart('Start', 'Time to the first picture, no network time', 'ms', 0, [['First visit', a.firstPictureMs, b.firstPictureMs], ...(a.warmPictureMs ? [['Second visit', a.warmPictureMs, b.warmPictureMs]] : [])], `In Chrome. The first look of the two games is not the same: the original starts with Low on the first visit, and the port with High. On the second visit, the browser has the files and the compiled code.`)
}

const file = (place, game) => join(root, '.build/afterglow-bench', `${place}-2560x1440-chrome-${o.pictures}-${game}.jpg`)
const image = (place, game) => `data:image/jpeg;base64,${readFileSync(file(place, game)).toString('base64')}`
const pairs = PLACES.filter((p) => existsSync(file(p.id, 'original')) && existsSync(file(p.id, 'port')))

const text = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const show = (v, c) => `${v.toLocaleString('en', { minimumFractionDigits: c.digits, maximumFractionDigits: c.digits })}${c.unit && ` ${c.unit}`}`
/** Below 3 % is less than the difference between two runs. */
const verdict = (a, b) => (Math.abs(a - b) <= 0.03 * Math.max(a, b) ? 'equal' : b < a ? 'port' : 'original')
const factor = (a, b) => { const k = Math.max(a, b) / Math.max(1e-9, Math.min(a, b)); return k > 99 ? '' : `${k.toFixed(k < 10 ? 2 : 0)}×` }

function drawChart(c) {
  const most = Math.max(...c.rows.flatMap((r) => [r[1], r[2]]), 1e-9)
  const bar = (name, v) => `<div class="bar ${name}" title="${name === 'port' ? 'Nullblood' : 'Original'}: ${show(v, c)}"><i style="width:${(v / most * 100).toFixed(1)}%"></i><b>${show(v, c)}</b></div>`
  return `<figure><figcaption><h3>${text(c.title)}</h3>${c.note && `<p>${text(c.note)}</p>`}</figcaption>${c.rows.map(([name, a, b, note]) =>
    `<div class="row"><div class="name">${text(name)}${note ? `<small>${text(note)}</small>` : ''}</div><div>${bar('original', a)}${bar('port', b)}</div></div>`).join('')}</figure>`
}
const lines = (winner) => charts.filter((c) => !c.neutral).flatMap((c) => c.rows.filter(([, a, b]) => verdict(a, b) === winner)
  .map(([name, a, b]) => [Math.max(a, b) / Math.max(1e-9, Math.min(a, b)), `<tr><td>${text(c.section)}: ${text(c.title)}, ${text(name)}</td><td>${show(a, c)}</td><td>${show(b, c)}</td><td>${factor(a, b)}</td></tr>`])).sort((a, b) => b[0] - a[0]).map(([, row]) => row)
const losses = lines('original'), wins = lines('port'), equal = lines('equal')
const table = (rows, word) => `<div class="scroll"><table><tr><th>Number</th><th>Original</th><th>Nullblood</th><th>${word}</th></tr>${rows.join('')}</table></div>`
const all = [...cases.flatMap((c) => [c.original, c.port])], loads = all.map((g) => g.load)
const when = all.map((g) => g.time).sort()
const sections = [...new Set(charts.map((c) => c.section))]

const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Afterglow: original and Nullblood</title>
<style>
  :root { color-scheme: dark; --ground: #111318; --card: #191919; --ink: #efefef; --soft: #a6a6a6; --line: #34363c; --original: #338ced; --port: #e76624 }
  * { box-sizing: border-box }
  body { margin: 0; background: var(--ground); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; -webkit-text-size-adjust: 100% }
  main { max-width: 1120px; margin: 0 auto; padding: calc(env(safe-area-inset-top) + 28px) max(16px, env(safe-area-inset-right)) 64px max(16px, env(safe-area-inset-left)) }
  h1 { font-size: clamp(28px, 6vw, 44px); line-height: 1.1; margin: 0 0 10px; text-wrap: balance }
  h2 { font-size: 24px; margin: 48px 0 12px }
  h3 { font-size: 16px; margin: 0 }
  p { margin: 0 0 10px; max-width: 68ch }
  figcaption p, small, .foot { color: var(--soft); font-size: 14px }
  .key { display: flex; gap: 20px; margin: 16px 0 }
  .key span::before { content: ''; display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 8px; background: var(--c) }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr)); gap: 16px }
  figure { margin: 0; padding: 16px; background: var(--card); border: 1px solid var(--line); border-radius: 10px; min-width: 0 }
  figcaption { margin-bottom: 12px }
  .row { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px; padding: 7px 0; align-items: center }
  .name { font-size: 14px; line-height: 1.3 } .name small { display: block; font-size: 12px }
  .bar { display: flex; align-items: center; gap: 8px; height: 18px; padding-right: 84px }
  .bar + .bar { margin-top: 2px }
  .bar i { display: block; flex: none; height: 14px; min-width: 2px; border-radius: 0 4px 4px 0 }
  .bar b { font: 500 13px/1 system-ui; white-space: nowrap; font-variant-numeric: tabular-nums }
  .original i { background: var(--original) } .port i { background: var(--port) }
  .pair { position: relative; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 10px; background: #000; touch-action: pan-y; --at: 50% }
  .pair img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none }
  .pair .right { clip-path: inset(0 0 0 var(--at)) }
  .pair::after { content: ''; position: absolute; top: 0; bottom: 0; left: var(--at); width: 2px; margin-left: -1px; background: #fff; pointer-events: none }
  .pair input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y }
  .pair:focus-within { outline: 2px solid #fff; outline-offset: 2px }
  .pair em { position: absolute; bottom: 8px; padding: 2px 8px; border-radius: 6px; background: #000a; font: 600 13px/1.5 system-ui; pointer-events: none }
  .pair em:first-of-type { left: 8px } .pair em:last-of-type { right: 8px }
  .shots { display: grid; gap: 24px } .shots h3 { margin-bottom: 8px }
  .scroll { overflow-x: auto } table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums }
  th, td { text-align: right; padding: 8px 0 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; white-space: nowrap }
  th:first-child, td:first-child { text-align: left; padding-left: 0; white-space: normal; min-width: 116px }
  summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600 }
</style>
<main>
<h1>Afterglow: original and Nullblood</h1>
<p>The original uses three.js and WebGL 2. The port uses Nullblood and WebGPU. Both ride with the same stored keys, stop at the same five places, and have a canvas of the same size. The text of each chart gives the size of the 3D picture.</p>
<p>In ${wins.length} of ${wins.length + losses.length + equal.length} numbers the port is better. In ${losses.length} the original is better. ${equal.length} are equal (3 % or less).</p>
<div class="key"><span style="--c:var(--original)">Original</span><span style="--c:var(--port)">Nullblood</span></div>
${pairs.length ? `<h2>The same place in both games</h2><p>Move the line. Left is the original, right is Nullblood. Both at ${titleCase(o.pictures)}. The original shows its text in the page and not in the picture, so its text is not here.</p><div class="shots">${pairs.map((p) =>
    `<section><h3>${p.name}</h3><div class="pair"><img alt="${p.name} in the original" src="${image(p.id, 'original')}"><img class="right" alt="${p.name} in Nullblood" src="${image(p.id, 'port')}"><em>Original</em><em>Nullblood</em><input type="range" min="0" max="100" step="0.1" value="50" aria-label="${p.name}: move the line between the original and Nullblood"></div></section>`).join('')}</div>` : ''}
<h2>What the port loses</h2>
${losses.length ? `<p>The original is better in these ${losses.length} numbers. The largest difference is first.</p>` + table(losses, 'More') : '<p>No number in this run.</p>'}
${sections.map((s) => `<h2>${text(s)}</h2><p class="foot">Short bars are better.</p><div class="grid">${charts.filter((c) => c.section === s).map(drawChart).join('')}</div>`).join('')}
<h2>All other numbers</h2>
<details><summary>The port is better: ${wins.length}</summary>${table(wins, 'Less')}</details>
<details><summary>Equal: ${equal.length}</summary>${table(equal, 'Difference')}</details>
<h2>How to read this</h2>
<p>“Time for one picture” is the same picture many times, and then one wait until the graphics card has finished. It is the median of nine. Both games are open in one page, and they work in turn.</p>
<p>Low, Medium and High are the steps with the same name in both games. ${MEDIUM} The two games do not make soft edges in the same way: more samples for each pixel, or one sample and a filter in the last pass. The filter costs less, and thin things can look less smooth. The original has no Ultra, so there the port at Ultra stands against the original at High, its best.</p>
<p>The bikes are less than one meter apart at each place, not at the exact same point.</p>
${o.phone ? '' : '<p>No number on this page comes from a phone.</p>'}
<p class="foot">Mac with ${all.length ? `load ${Math.min(...loads).toFixed(1)} to ${Math.max(...loads).toFixed(1)}` : 'no run'}. Measured ${when[0]?.slice(0, 16).replace('T', ' ')} to ${when.at(-1)?.slice(0, 16).replace('T', ' ')} UTC. Port at commit ${[...new Set(cases.map((c) => c.port.commit))].join(', ')}, original at commit ${[...new Set(cases.map((c) => c.original.commit))].join(', ')}.</p>
</main>
<script>
  for (const input of document.querySelectorAll('.pair input')) input.oninput = () => input.parentElement.style.setProperty('--at', input.value + '%')
</script>
</html>
`
mkdirSync(join(root, 'dist/afterglow-bench'), { recursive: true })
writeFileSync(join(root, 'dist/afterglow-bench/index.html'), html)
console.log(`dist/afterglow-bench/index.html: ${(html.length / 1e6).toFixed(1)} MB, ${pairs.length} pairs of pictures. Port better ${wins.length}, original better ${losses.length}, equal ${equal.length}`)
