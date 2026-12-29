// The page of all measurements, dist/score/. It has no script. The colors, the faces and the top bar come from site/style.css.
import { readFileSync } from 'node:fs'
import { fmt, pairs, races } from './board.mjs'
import { verdict } from './targets.mjs'
import { root } from '../lib/files.mjs'

const sign = readFileSync(root + '/site/index.html', 'utf8').match(/<svg viewBox="0 0 80 108".*?<\/svg>/)[0]

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const title = r => r.variant === 'lab' ? r.game : r.scene === 'physics' ? r.variant : r.scene + ' · ' + r.variant
const count = r => r.n > 1 ? ' × ' + fmt(r.n) : ''

function bar({ ref, current, frames }) {
  const ms = current['serial p99 ms']
  const { label, missed } = verdict(ref, 'serial p99 ms', ms)
  return `<li><span>${escape(title(ref) + count(ref))}<small>${ref.commit.slice(0, 7)}</small></span>
    <span class="track"><i style="width:${Math.min(100, ms / 35 * 100)}%" class="${missed ? 'over' : ''}"></i></span>
    <b class="${missed ? 'miss' : ''}">${fmt(ms)}<small>n=${frames.serial}</small></b><span>${label}</span></li>`
}

function detail({ ref, current, last, prior, phone, phoneRuns, n, total, load, busy, frames }) {
  const cpu = ref.game === 'physics'
  const note = [ref.game, ref.commit.slice(0, 7) + (ref.dirty ? '+' : ''), cpu ? 'CPU only' : ref.env.width + '×' + ref.env.height,
    n + '/' + total + ' runs' + (n < 3 ? ' · smoke' : '')]
  if (busy) note.push('busy machine')
  if (load !== '—') note.push('load ' + load)
  if (phoneRuns) note.push(phoneRuns + ' phone ' + (phoneRuns < 3 ? 'smoke' : 'runs'))
  const rows = Object.entries(current).map(([metric, value]) => {
    const { label, missed } = verdict(ref, metric, value)
    const previous = last[metric]
    const delta = previous > 0 ? ((value - previous) * 100 / previous).toFixed(1) + '%' : '—'
    return `<tr><td>${escape(metric)}</td><td>${label}</td><td class="${missed ? 'miss' : ''}">${fmt(value)}</td><td>${fmt(previous)}</td><td>${delta}</td><td>${fmt(phone[metric])}</td></tr>`
  })
  return `<details><summary>${escape(title(ref) + count(ref))}<small>${escape(note.join(' · '))}</small></summary>
    ${n ? `<p>Samples per run · CPU ${frames.CPU} · serial ${frames.serial} · GPU ${frames.GPU}</p><div class="scroll"><table><thead><tr><th>Metric</th><th>Target</th><th>Desktop</th><th>Last ${prior ?? ''}</th><th>Change</th><th>Phone</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<p>${ref.status === 'absent' ? escape(ref.error) : 'Run did not finish.'}</p>`}</details>`
}

function comparison(groups) {
  const tables = pairs(groups), kernels = races(groups)
  const render = (values, tag, header) => '<tr>' + values.map((v, i) =>
    `<${tag} data-heading="${escape(header[i])}">${escape(v)}</${tag}>`).join('') + '</tr>'
  const show = ({ header, rows }) => `<div class="paired"><table><thead>${render(header, 'th', header)}</thead>
  <tbody>${rows.map(row => render(row, 'td', header)).join('')}</tbody></table></div>`
  return (kernels ? `<h2>Blood, plain JavaScript and C</h2>
  <p>The games are written in <a href="https://blood-lang.org">Blood, a programming language</a>. Each number is the time for one simulation step at a demanding moment of the game. It’s a p99 in ms, so 99 out of 100 steps took this long or less, and the number of steps is in parentheses. The plain JavaScript follows the same rules and uses typed arrays. The C follows them too, with hand-written WebAssembly SIMD. All of them run in one page and take turns every 20 steps. C has to end on the same state hash as Blood. The fastest JavaScript can round differently, so there a slower JavaScript version has to match the hash of Blood for the first 40 steps. The Blood time is for the full game step.</p>
  ${show(kernels)}` : '') + (!tables.length ? '' : `<h2>Side by side with three.js and PixiJS</h2>
  <p>Serial p99 is the time in ms that 99 out of 100 frames stayed under, waiting for the GPU included, with the number of frames in parentheses. “Nullblood off” means that readback is off (<code>readback=0</code>), to match the other libraries. A second pass with the default settings gives the default serial p99 and the GPU p99. Each round has the GPU to itself, and the order flips every other round. Load is the average for the last minute, followed by the number of cores. DNF means fewer than 20 frames, a timeout or a failed run.</p>
  ${tables.map(show).join('')}
  <p>S3 batches automatically, so compare it with three.js BatchedMesh. Mesh draws every cube on its own. S4 uses explicit instances. Nullblood runs a depth pass, PBR and HDR here, while three.js uses Lambert lighting. S1 moves its sprites on the CPU, like PixiJS ParticleContainer. S2 moves particles on the GPU, and we have nothing to compare it with.</p>`)
}

export function html({ groups, label, devices }) {
  const charts = groups.filter(g => g.n >= 3 && g.current['serial p99 ms'] !== undefined)
  const fixed = charts.filter(g => g.ref.variant !== 'lab')
  const env = (charts[0] ?? groups[0])?.ref.env
  const revision = groups[0]?.ref.finalSet ? 'Release ' + groups[0].ref.commit.slice(0, 7) : 'Development runs'
  const busy = groups.some(g => g.busy)
  const cube = groups.find(g => g.ref.scene === 'S0' && g.ref.variant === 'cube')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#1E0509"><title>Nullblood: all measurements</title>
<link rel="icon" href="../site/drop.svg"><link rel="stylesheet" href="../site/style.css">
<style>
body{font-size:16px;font-variant-numeric:tabular-nums}header{padding-bottom:40px}h1{margin:clamp(28px,5vw,60px) var(--edge) 0;font-size:clamp(min(38px,9.4vw),7vw,88px)}header p{margin:14px var(--edge) 0;max-width:70ch}
main{background:#fff;color:var(--print);padding:1px var(--edge) 72px}h2{margin-top:56px;font-size:clamp(26px,3.4vw,40px)}main p{margin:10px 0;max-width:78ch}small{font-size:13px;font-weight:400}
ul{list-style:none;padding:0;margin-top:20px;border-top:var(--line) solid}li{display:grid;grid-template-columns:minmax(116px,26%) 1fr 76px 76px;align-items:center;text-align:right;border-bottom:1px solid #0C0C0C30;min-height:48px;gap:12px}li span:first-child,td:first-child,th:first-child{text-align:left}li small{display:block}li:first-child{font-weight:600;font-size:14px;min-height:40px}li:first-child span:nth-child(2){text-align:center}
.track{background:#0C0C0C12;height:18px}i{display:block;height:100%;background:var(--print)}.over{background:repeating-linear-gradient(135deg,var(--blood) 0 6px,#fff 6px 9px)}.miss{color:var(--blood);font-weight:700}.miss:not(li b)::after{content:" over"}li .miss::before{content:"over ";font-size:13px}
li .miss small{color:var(--print)}header .miss{color:var(--gold)}header .miss::after{content:none}
.scroll{overflow-x:auto;margin:14px 0}.scroll table{min-width:570px}.scroll th{white-space:nowrap}table{width:100%;border-collapse:collapse;text-align:right;margin-top:16px}td,th{padding:9px 6px;border-bottom:1px solid #0C0C0C30}th{font-size:14px;font-weight:600;border-bottom:var(--line) solid}
details{border-bottom:1px solid #0C0C0C30}h2+p+details{border-top:var(--line) solid}summary{cursor:pointer;font-weight:700;font-size:18px;padding:14px 0;min-height:48px}summary small{margin-left:14px}
.paired td{font-size:15px}.paired th{overflow-wrap:anywhere;vertical-align:bottom}.paired tbody tr:has(td:first-child:not(:empty)) td:first-child{font-weight:600}
@media(max-width:885px){.paired thead{display:none}.paired tr{display:block;margin-bottom:26px;border-top:var(--line) solid}.paired td{display:flex;justify-content:space-between;padding:6px 0}.paired td::before{content:attr(data-heading);font-weight:400}.paired td:first-child{font-weight:700;max-width:none}}
@media(max-width:600px){body{font-size:15px}summary small{display:block;margin:4px 0}li{grid-template-columns:104px 1fr 58px 50px;gap:8px}li .miss::before{content:"over";display:block}td,th{padding:9px 3px}td:first-child{overflow-wrap:anywhere;max-width:112px}}
</style>
<body><header><div class="bar"><a class="logo" href="../" aria-label="Nullblood, all games">${sign}<span>null</span><b>blood</b></a><nav aria-label="Page"><a class="keep" href="../">All games</a><a href="../bench/">Measure this device</a></nav></div>
<h1>All measurements</h1>
<p>${env ? escape(env.machine + ' · ' + env.browser) : 'No complete desktop measurements'} · ${revision}${busy ? ' · <span class="miss">busy machine</span>' : ''}</p>
<p>Desktop numbers are medians of at least three runs, and every GPU test had the GPU to itself. “Smoke” marks a shorter test. A difference under 10% can be noise.</p></header><main class="paper">
${charts.length ? `<h2>Desktop frame time</h2><p>Serial p99 includes the wait for the GPU. Shorter is better. The small number is the frame count per run, and a striped red bar missed its desktop target.</p>
<ul><li><span>Scene</span><span>0 – 35 ms</span><span>p99 ms</span><span>Target</span></li>
${(fixed.length ? fixed : charts).map(bar).join('')}</ul>` : ''}
${comparison(groups)}
${cube ? `<h2>First frame</h2>
<p>S0 · ${cube.ref.commit.slice(0, 7)} · ${cube.n < 3 ? 'smoke · ' : ''} ${fmt(cube.current['first frame ms'])} ms in fresh Chrome profiles. The system shader cache stays in place.</p>
<p>Code with Brotli · ${fmt(cube.current['first frame br bytes'])} bytes for frame one. ${cube.ref.totalBrotliBytes ? `Audio adds ${fmt(cube.current['late audio br bytes'])} bytes. The total is ${fmt(cube.current['total code br bytes'])} bytes.` : 'This run did not measure the later audio download.'}</p>` : ''}
<h2>Phone</h2><p>${escape(label ?? 'No saved phone benchmark.')}</p>
${devices.length ? `<p>The phone follows its own recorded script. “Smoke” here means fewer than three runs. Times are p99 in ms. “Work” is a ratio: the median GPU time divided by the time of a calibration pass.</p>
<table><thead><tr><th>Game</th><th>Runs</th><th>Frame</th><th>CPU</th><th>GPU</th><th>Work</th></tr></thead><tbody>
${devices.map(g => `<tr><td>${escape(g.game)}</td><td>${g.n}${g.n < 3 ? ' smoke' : ''}</td><td>${fmt(g.values['interval p99 ms'])}</td><td>${fmt(g.values['CPU p99 ms'])}</td><td>${fmt(g.values['GPU total p99 ms'])}</td><td>${fmt(g.values['GPU work ratio'])}</td></tr>`).join('')}
</tbody></table>` : ''}
<h2>Scene by scene</h2><p>Open a scene for its pass times, download size, startup, heap growth and simulation speed. The targets are for the desktop. The small lab scenes have no targets, only limits to compare with. JS heap growth includes garbage collection. For simulation speed in a real game, look at S6. A dash means we didn’t measure it or there’s no target.</p>
${groups.map(detail).join('')}
</main><footer><p><a href="https://blood-lang.org">Blood, the programming language</a></p></footer></html>`
}
