// The page: buttons, progress, and a runner that sends each result at once and continues after a reload.
import { audio } from './audio.js'
import { idle, lostDevice } from './game.js'
import { compiler, kernels, particles } from './ladder.js'
import { costs } from './costs.js'
import { CASES, late } from './late.js'
import { alive, forget, note, pageStart } from './memory.js'
import { PAINTINGS, paint } from './paint.js'
import { PARTS, parts } from './parts.js'
import { momentOf } from './replay.js'
import { drop, goesOn, save, take, unfinished } from './run.js'
import { device, hashes, heat, play, QUALITY, sample, session, visit } from './steps.js'
import { fingers, fold, sounds, taps } from './touch.js'
import { live, PICTURE_STEPS, pictures } from './versus.js'
import { where } from './where.js'
import { GAMES as SAMPLED, samples } from './samples.js'
import { STEPS as SLUMBERFELL, slumberfell } from './slumberfell.js'
import { flood, SQUARES, squares, world, WORLDS } from './worlds.js'

const main = document.querySelector('main')
const progress = document.querySelector('#progress')
const stop = document.querySelector('#stop')
const games = await (await fetch('games.json')).json()
const LIMIT = 40 // seconds, for a step with no `limit` of its own.
const query = new URLSearchParams(location.search)
const TIME = Number(query.get('time') ?? 1) // `?time=0.1` makes the long steps shorter, to test the page.
const STEPS = query.get('steps')?.split(',').filter(Boolean) // `?steps=play,hash` runs only these steps. A variant or a quality is a name too.
const SLICE_MS = Number(query.get('slice') ?? Infinity) * 1000 // `?slice=12` stops after 12 s, and a reload continues.
const sliceFrom = Number(sessionStorage.getItem('slice') ?? Date.now()) // A step can open a new page in the same slice.
sessionStorage.setItem('slice', sliceFrom)
const MOST_OLD = 8

// These also run at low and high. All others run at medium only, so that START needs less than 5 minutes.
const LEVELS = ['gilt', 'knell', 'myriad', 'lamplighter', 'labpost']
// The short session for the newest games, and the most important first. A game with no build is left out.
const BEST = ['myriad', 'aurochs', 'smelt', 'spire', 'skein', 'gilt', 'knell'].filter((game) => games.includes(game))
const VISITS = 18
const visits = Array.from({ length: VISITS }, (_, i) => {
  const game = BEST[i % BEST.length]
  return { step: 'visit', target: game, variant: `${i + 1}`, text: `Visit ${i + 1} of ${VISITS}`, leave: true, run: () => visit(game, 2 * TIME) }
})
const HOST_CASES = ['', 'readback=0', 'telemetry=0', 'readback=0&telemetry=0&scale=1', '']

// The variant names the measured part. So a result of a title does not compare with a result of real play.
const playStep = (game, quality, options) => {
  const { play: name, from, to } = momentOf(game)
  return {
    step: 'play', target: game, quality: QUALITY[quality], variant: `${name.replace(' ', '-')}-${from}-${to}`,
    text: `${game}, ${QUALITY[quality]} quality`, run: () => play(game, { quality, ...options, scale: TIME }),
  }
}

const worldName = (kind, size) => WORLDS[kind] ? `${WORLDS[kind].name}: ${(WORLDS[kind].shown ?? Number)(size).toLocaleString('en')} ${WORLDS[kind].unit}` : `3D, ground that loads: ${size}`
const worldStep = (kind, size, limit = 90) => ({
  step: kind, target: WORLDS[kind].game, variant: `${size}`, text: worldName(kind, size), limit, leave: true, grows: true, run: (ctx) => world(kind, size, ctx.part, 6 * TIME),
})

const squareSteps = (seconds) => Object.keys(SQUARES).map((variant, i, all) => ({
  step: 'squares', target: 'labsquares', quality: 'medium', variant, text: `Ground that loads: ${i + 1} of ${all.length}`, limit: 60, leave: true,
  run: () => squares({ ...SQUARES[variant], seconds: seconds * TIME, count: false }),
}))
const paintSteps = () => Object.entries(PAINTINGS).map(([variant, { text }]) => ({
  step: 'paint', target: 'labpaint', quality: 'medium', variant, text: `A painting that loads: ${text}`, limit: 60, leave: true, run: () => paint(variant, 8 * TIME),
}))

const PLANS = {
  final: {
    button: 'Start, 4 minutes', note: 'Tap the screen for the first 20 seconds, then put the phone down. The page plays a handful of the games, then opens them over and over to see if anything breaks.',
    items: () => [
      { step: 'late', variant: 'blank-tap', text: 'Tap', hands: true, run: (ctx) => late(ctx, 'blank-tap', 8 * TIME) },
      { step: 'device', text: 'The phone', run: device },
      ...visits.slice(0, BEST.length), // First, because the phone does not know the shaders yet.
      ...BEST.map((game) => playStep(game, 1, { image: true })),
      ...BEST.map((game) => ({ step: 'hash', target: game, text: `${game}: same result as the Mac?`, run: () => hashes(game) })),
      ...visits.slice(BEST.length),
    ],
  },
  afterglow: {
    button: 'Afterglow: the finish, 2 minutes', note: 'The same ride to the finish line, over and over, with a different effect switched off each time. Some of it will look broken, and it\'s meant to. Put the phone down first.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      playStep('afterglow', 1),
      ...Object.keys(PARTS).map((variant) => ({ step: 'parts', target: 'afterglow', variant, text: `Without a part: ${variant}`, run: () => parts(variant) })),
      { ...playStep('afterglow', 1), variant: 'again' },
    ],
  },
  versus: {
    needs: '/afterglow-original/index.html',
    button: 'Afterglow: the original and our version, 2 to 3 minutes', note: 'The original game and our version take turns at the same spots on the road. Hold the phone the way you\'d play, but keep your fingers off the screen. This one works on a computer too.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...PICTURE_STEPS.map((quality) => ({ step: 'versus', target: 'afterglow', quality, variant: 'pictures', text: `One picture, ${quality}`, limit: 240, run: () => pictures(quality) })),
      ...[1, 2].flatMap((n) => ['original', 'port'].map((name) => ({
        step: 'versus', target: 'afterglow', variant: `live-${name}-${n}`, text: `The ride: ${name === 'port' ? 'Nullblood' : 'original'}`, limit: 90, run: () => live(name, 3 * TIME),
      }))),
    ],
  },
  where: {
    button: 'Afterglow: where the time goes, about 1 minute', note: 'Our version only. It freezes a frame, then leaves out one thing at a time, such as the shadows. Hold the phone the way you\'d play, but keep your fingers off the screen.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...['medium', 'high'].flatMap((quality) => ['parts', 'one-sample', 'half-size'].map((variant) => ({
        step: 'where', target: 'afterglow', quality, variant, text: `${quality}: ${variant.replace('-', ' ')}`, limit: 90, run: () => where(quality, variant),
      }))),
    ],
  },
  slumberfell: {
    button: 'Slumberfell: where the time goes, about 2 minutes', note: 'Freezes three views and leaves out one thing at a time. Some will look wrong. Put the phone down first.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...SLUMBERFELL.map(([variant, text]) => ({
        step: 'slumberfell', target: 'slumberfell', quality: 'medium', variant, text, limit: 180, run: (ctx) => slumberfell(variant, ctx.part),
      })),
    ],
  },
  samples: {
    button: '3D games: smooth edges on or off, about 1 minute', note: 'One frozen frame from each 3D game in the test, drawn with 4x MSAA and without it.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...SAMPLED.flatMap((game) => [false, true].map((single) => ({ step: 'samples', target: game, quality: 'medium', variant: single ? 'one' : 'four', text: `${game}, ${single ? '1 sample' : '4 samples'}`, limit: 60, run: () => samples(game, single) }))),
    ],
  },
  costs: {
    button: 'What each effect costs, about 2 minutes', note: 'Starts with a plain scene and adds one thing at a time: smoke, leaves, lamps with shadows, water, a second camera.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...['medium', 'high'].map((quality) => ({ step: 'costs', target: 'labcost', quality, text: `The parts, ${quality} quality`, limit: 120, run: () => costs(quality) })),
    ],
  },
  worlds: {
    button: 'How large can a world be? About 5 minutes', note: 'Opens a 2D cave and a 3D land in larger and larger sizes, with all of it in memory. Then it walks through 30 places that load on the way. The browser may give up and reload the page. That is a result too, and the test goes on by itself. Put the phone down first.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...Object.entries(WORLDS).flatMap(([kind, { sizes, limit }]) => sizes.map((size) => worldStep(kind, size, limit))),
    ],
  },
  ground: {
    button: 'Worlds that load while you walk, about 3 minutes',
    note: 'Put the phone down, tap once to start, and don\'t touch it until the page says Done. It walks through places and over ground that load on the way. Then it opens two large worlds with all of it in memory. You may hear some sound, and the page may reload by itself. There is nothing to watch or judge.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      // First, on the page of the tap: a new page has no sound.
      worldStep('places', 30, 150),
      ...squareSteps(10),
      worldStep('vast', 16), worldStep('vast', 32),
    ],
  },
  loads: {
    button: 'Things that load while you play, about 3 minutes',
    note: 'Put the phone down, tap once to start, and don\'t touch it until the page says Done. It walks through places, over ground and past large paintings that all load on the way. The page reloads by itself between the steps, and the last step can stop with an error on purpose. There is nothing to watch or judge.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      worldStep('places', 15, 150),
      ...paintSteps(),
      ...squareSteps(5),
      worldStep('vast', 32),
      // The last one, because the browser can take the device away here.
      { step: 'flood', target: 'labsquares', quality: 'medium', text: 'Many pictures at the same time', limit: 60, leave: true, mayLose: true, run: () => flood(4096) },
    ],
  },
  paint: {
    button: 'Large paintings that load, under a minute',
    note: 'Put the phone down, tap once to start, and don\'t touch it until the page says Done. A wall of blocks gets a new painting again and again. There is nothing to watch or judge.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      ...paintSteps(),
    ],
  },
  main: {
    button: 'All games, just under 5 minutes', note: 'Every game plays back a recording. Put the phone down and leave it alone. Nobody is really touching the screen, so this can\'t catch a frame that drops because of a tap.',
    items: () => [
      { step: 'device', text: 'The phone', run: device },
      { step: 'audio', text: 'The cost of the sound', run: audio },
      ...games.map((game) => ({ step: 'hash', target: game, text: `${game}: same result as the Mac?`, run: () => hashes(game) })),
      ...games.map((game) => playStep(game, 1, { image: true })),
      ...games.filter((game) => LEVELS.includes(game)).flatMap((game) => [0, 2].map((quality) => playStep(game, quality))),
      { step: 'compiler', text: 'How fast are new shaders?', run: compiler },
      { step: 'kernels', text: 'Processor speed', limit: 60, run: kernels },
      { step: 'particles', text: 'How many particles?', limit: 60, run: particles },
    ],
  },
  touchab: {
    button: 'Late frames when you tap and drag, 90 seconds', note: 'Follow the prompts to tap and drag. We want to know which step between your finger and the screen makes a frame late.', hands: true,
    items: () => CASES.map((variant, i) => ({
      step: 'late', target: 'labfeel', quality: 'medium', variant: `${i + 1}-${variant}`, text: 'Next', run: (ctx) => late(ctx, variant, 8 * TIME),
    })),
  },
  stop: {
    onePage: true,
    button: 'Page reloads, 1 minute', note: 'Sometimes the browser gives up on the page and reloads it. This tries to make that happen, so leave the phone alone.',
    // Two START runs stopped at myriad low, after 27 games. Here it comes first, on a new page, and then after large games.
    items: () => [
      ...[1, 2].map((n) => ({ ...playStep('myriad', 0), variant: `${n}-first` })),
      ...[1, 2, 3].flatMap((n) => [['gilt', 2], ['lab3d', 2], ['myriad', 0]].map(([game, quality]) => ({ ...playStep(game, quality), variant: `${n}-after` }))),
    ],
  },
  drops: {
    button: 'Dropped frames, 3 minutes', note: 'The page tells you when to leave it alone, when to play and when to keep a finger moving. Meanwhile it switches parts of itself on and off to see which ones cost frames.', hands: true,
    items: () => [
      { step: 'idle', text: 'Just wait', run: () => idle(10 * TIME) },
      { step: 'session', target: 'labfeel', quality: 'medium', text: 'Play', run: (ctx) => session(ctx, 'labfeel', TIME) },
      ...HOST_CASES.map((host, i) => ({
        step: 'drops', target: 'labfeel', quality: 'medium', variant: `${i + 1}-${host || 'normal'}`.replaceAll('&', '-').replaceAll('=', ''),
        text: 'Next', run: (ctx) => sample('labfeel', { seconds: 15 * TIME, query: host, gpu: false, ready: (win) => moving(ctx, win) }),
      })),
    ],
  },
  heat: {
    button: 'Heat, 3 minutes', note: 'Runs Gilt on its high setting for three minutes to see whether it slows down. Put the phone down first, because it may get warm.',
    items: () => [{ step: 'heat', target: 'gilt', quality: 'high', text: 'gilt', limit: 240, run: (ctx) => heat(ctx, 'gilt', Math.round(180 * TIME)) }],
  },
  touch: {
    button: 'Touch and sound, about 2 minutes', note: 'Turn the sound on. The page asks you to tap, to turn the phone and to listen.', hands: true,
    items: () => [
      { step: 'taps', target: 'knell', text: 'Touch', run: taps },
      { step: 'fingers', text: 'Fingers', run: fingers },
      { step: 'fold', target: 'knell', text: 'Wait a moment', run: fold },
      { step: 'sounds', target: 'labaudio', text: 'Sound', run: sounds },
    ],
  },
}

/** Late frames occur in play, not in a game that nobody touches. So each case needs a finger that moves. */
function moving(ctx, win) {
  ctx.say('Move one finger around, and keep it moving')
  return new Promise((resolve) => win.addEventListener('pointerdown', resolve, { once: true }))
}

/** The longest time of a step in seconds. */
const limitOf = (item, hands) => item.limit ?? (hands ? 600 : LIMIT)
const visible = () => document.hidden && new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }))

/** Sends one record. A bad network must not stop the run. The answer can have the result of Node. */
async function send(run, record, image) {
  const name = [record.step, record.target, record.quality, record.variant].filter(Boolean).join('-')
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (image) await fetch(`/telemetry/bench/${run.id}/${name}.png`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: image })
      const response = await fetch(`/telemetry/bench/${run.id}`, { method: 'POST', body: JSON.stringify(record) })
      if (response.ok) return await response.json()
    } catch { /* Try again. */ }
    await new Promise((resolve) => setTimeout(resolve, 700))
  }
  ;(run.unsent ??= []).push(record) // `finish` sends it again. The picture is lost.
  return {}
}

async function attempt(item, ctx) {
  let timer
  let hidden = false
  const watch = () => { hidden ||= document.hidden }
  document.addEventListener('visibilitychange', watch)
  const limit = limitOf(item, ctx.hands)
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`no result in ${limit} s`)), limit * 1000) })
  let result
  try {
    const { data, errors = [], image } = await Promise.race([item.run(ctx), late, ...item.mayLose ? [] : [lostDevice()]])
    result = { status: errors.length ? 'fail' : 'ok', errors, data, image }
  } catch (e) {
    result = { status: 'fail', errors: [`${e.name}: ${e.message}`, ...e.messages ?? []], data: {} }
    for (const rest of document.querySelectorAll('iframe, .pad')) rest.remove()
  } finally {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', watch)
  }
  return { ...result, hidden }
}

/** Shows text and buttons over the page. The promise gives the text of the button. `now` runs in the click itself. */
function ask(text, answers, now) {
  progress.classList.add('hands')
  progress.textContent = text
  return new Promise((resolve) => {
    for (const answer of answers) {
      const b = document.createElement('button')
      b.textContent = answer
      b.onclick = () => { now?.(); resolve(answer) }
      progress.append(b)
    }
  })
}
const say = (text) => {
  if (progress.firstChild?.nodeType === Node.TEXT_NODE) progress.firstChild.data = text
  else progress.prepend(text)
}

let lock
async function keepAwake() {
  try { lock = await navigator.wakeLock.request('screen'); return 'on' } catch (e) { return e.message }
}
document.addEventListener('visibilitychange', () => { if (lock && !document.hidden) keepAwake() })

async function execute(run) {
  const { items } = PLANS[run.plan]
  take(run)
  const plan = items().filter((item) => !STEPS?.length || [item.step, item.variant, item.quality].some((name) => STEPS.includes(name)))
  const wakeLock = await keepAwake()
  main.hidden = true
  progress.hidden = false
  stop.hidden = false
  // One record for each start of the page. After the first one, it says why the page started again.
  run.starts = (run.starts ?? 0) + 1
  const from = pageStart()
  if (from.stoppedByBrowser) run.stops = (run.stops ?? 0) + 1
  await send(run, { schema: 1, run: run.id, agent: navigator.userAgent, plan: run.plan, seq: run.next, of: plan.length, step: 'page', status: 'part', errors: [], data: { start: run.starts, standalone: matchMedia('(display-mode: standalone)').matches, ...from } })
  while (run.next < plan.length) {
    if (Date.now() - sliceFrom > SLICE_MS) { sessionStorage.removeItem('slice'); progress.textContent = 'Pause'; return }
    const item = plan[run.next]
    const hands = item.hands ?? PLANS[run.plan].hands
    progress.classList.toggle('top', !!hands)
    progress.classList.remove('hands')
    progress.innerHTML = `<small>Step ${run.next + 1} of ${plan.length}.${hands ? '' : ' Hands off the phone.'}</small>`
    say(item.text)
    const stopped = run.started === run.next // The page died in this step before.
    run.started = run.next
    save(run, limitOf(item, hands))
    note(`${item.step} ${item.target ?? ''} ${item.quality ?? ''}`)
    await visible()
    const record = (result) => ({
      schema: 1, run: run.id, agent: navigator.userAgent, plan: run.plan, seq: run.next, of: plan.length, step: item.step, target: item.target,
      quality: item.quality, variant: item.variant, viewport: [innerWidth, innerHeight], sinceStartMs: Date.now() - run.start, ...result,
    })
    const ctx = { hands, ask, say, part: (data) => send(run, record({ status: 'part', errors: [], data })) }
    // The next size is larger still. A page that stops too often gets an error page from the browser, and the run ends there.
    const useless = item.grows && run.rows.some((r) => r.step === item.step && r.status !== 'ok')
    let result = useless ? { status: 'ok', errors: [], data: { skipped: true } } : stopped ? { status: 'fail', errors: ['the page stopped in this step'], data: { last: from.last, stoppedByBrowser: from.stoppedByBrowser } } : await attempt(item, ctx)
    if (result.hidden && !hands) { await visible(); result = await attempt(item, ctx) }
    const { image, hidden, ...rest } = result
    rest.data ??= {}
    rest.data.memory = { ...rest.data.memory, alive: alive() } // The games that ended and still use memory.
    if (hidden) rest.data.hidden = true
    if (item.step === 'device') rest.data.wakeLock = wakeLock
    const complete = record(rest)
    const answer = await send(run, complete, image)
    run.rows.push(brief(complete, answer))
    run.next++ // Before `save`: a reload now starts the next step.
    save(run)
    // With the game still open. After the last one too, or the game covers the end screen.
    if (item.leave) { location.href = location.pathname + location.search; return }
    // Safari on the phone does not collect the games that ended, and stops the page after about 26. A new page has none.
    if (!hands && !PLANS[run.plan].onePage && alive() >= MOST_OLD && run.next < plan.length) { location.reload(); return }
  }
  await deliver(run)
}

/** Ends the run when each record is on the Mac. If not, the person can send them again. */
async function deliver(run) {
  progress.classList.remove('hands')
  progress.textContent = 'Sending the results'
  const { unsent = [] } = run
  run.unsent = undefined
  for (const record of unsent) await send(run, record)
  save(run)
  if (run.unsent) {
    await ask(`${run.unsent.length} results didn't get through. Keep this page open, check the Wi-Fi, and send them again.`, ['Send again'])
    return deliver(run)
  }
  run.done = true
  save(run)
  lock?.release()
  lock = undefined
  finish(run)
}

/** The numbers for the last screen. */
function brief({ step, target, quality, variant, status, errors, data }, answer) {
  return {
    versus: data.places && versusRows(data),
    costs: data.costs && { plain: data.plainMs.p50, ...Object.fromEntries(Object.entries(data.costs).map(([name, { ms }]) => [name, ms])) },
    world: data.world && { start: data.readyMs, memory: data.wasmMb + data.gpuMb + data.canvasMb, slow: data.crossing.frameMs.p99, work: data.crossing.cpuMs.max },
    step, target, quality, variant, moment: data.moment, status, error: errors[0]?.slice(0, 160), same: answer.same,
    frame: data.frameMs?.p50, slow: data.frameMs?.p99, dropped: data.droppedFrames, size: data.renderScale, gpu: data.gpuPassMs?.total?.p50, limit: data.limit,
  }
}

/** For the end screen: the original and the port, one row for each number. */
function versusRows({ versus, edges, drawn, game, places, all, look }) {
  if (versus === 'live') return [{ [game]: `${all.p50.toFixed(1)} / ${all.p99.toFixed(1)}, ${all.late} late, ${look.step}, ${drawn.join(' x ')}` }]
  if (versus !== 'pictures') return undefined
  return [...Object.entries(places).map(([name, p]) => ({ name, original: p.original.pictureMs.toFixed(2), port: p.port.pictureMs.toFixed(2) })), { name: 'Soft edges', ...edges }, { name: '3D picture', original: drawn.original.join(' x '), port: drawn.port.join(' x ') }]
}

function showVersus(rows) {
  const table = document.createElement('table')
  const line = (name, original, port) => { const row = table.insertRow(); for (const text of [name, original, port]) cell(row, text) }
  for (const { quality, versus } of rows.filter((r) => r.quality)) {
    line(`One picture, ms, ${quality}`, 'Original', 'Nullblood')
    for (const v of versus) line(v.name, v.original, v.port)
  }
  const live = rows.filter((r) => !r.quality).map((r) => r.versus[0])
  const [original, port] = ['original', 'port'].map((game) => live.filter((v) => v[game]).map((v) => v[game]))
  if (live.length) line('Real frames, ms: middle / slow', 'Original', 'Nullblood')
  original.forEach((text, i) => line(`Ride ${i + 1}`, text, port[i]))
  main.append(table)
}

/** One row for each part and one column for each quality. */
function showCosts(rows) {
  const table = document.createElement('table')
  const line = (...all) => { const row = table.insertRow(); for (const text of all) cell(row, text) }
  line('ms more for each part', ...rows.map((r) => r.quality))
  for (const name of Object.keys(rows[0].costs)) line(name === 'plain' ? 'The plain picture, all of it' : name, ...rows.map((r) => r.costs[name].toFixed(2)))
  main.append(table)
}

/** One row for each world. */
function showWorlds(rows) {
  const table = document.createElement('table')
  const line = (...all) => { const row = table.insertRow(); for (const text of all) cell(row, text) }
  line('World', 'Start, ms', 'Game memory, MB', 'Slow frame, ms', 'Longest work, ms')
  for (const { step, variant, world: w } of rows) line(worldName(step, step === 'squares' ? variant : Number(variant)), w.start.toFixed(0), w.memory.toFixed(0), w.slow.toFixed(1), w.work.toFixed(0))
  main.append(table)
}

const cell = (row, text, bad) => { const td = row.insertCell(); td.textContent = text ?? '–'; if (bad) td.className = 'bad' }

function finish(run) {
  progress.hidden = true
  stop.hidden = true
  main.hidden = false
  main.innerHTML = '<h1>Done. The results are saved, so you can close this page.</h1><p></p><table></table>'
  const failed = run.rows.filter((r) => r.status !== 'ok')
  const particle = run.rows.find((r) => r.limit !== undefined)
  const checks = run.rows.filter((r) => r.step === 'hash')
  main.querySelector('p').textContent = `${run.rows.length - failed.length} of ${run.rows.length} steps passed.`
    + (checks.length ? ` ${checks.filter((r) => r.same).length} of ${checks.length} games give the same result as the Mac.` : '')
    + (particle ? ` ${particle.limit.toLocaleString('en')} particles at 60 frames per second.` : '')
    + (run.stops ? ` Safari stopped the page ${run.stops} times, and the test continued.` : '')
  const table = main.querySelector('table')
  const timed = run.rows.filter((r) => r.frame)
  if (timed.length) table.innerHTML = '<tr><th>Game</th><th>Frame ms</th><th>Slow ms</th><th>Dropped</th><th>GPU ms</th><th>Picture size, lowest</th><th>Middle</th></tr>'
  for (const r of timed) {
    const row = table.insertRow()
    const { play, from, to } = r.moment ?? {}
    cell(row, [r.target ?? r.step, r.quality, r.moment ? `(${play}, tick ${from} to ${to})` : r.variant].filter(Boolean).join(' '), r.status !== 'ok')
    for (const v of [r.frame?.toFixed(1), r.slow?.toFixed(1), r.dropped, r.gpu?.toFixed(1), r.size?.min.toFixed(2), r.size?.middle.toFixed(2)]) cell(row, v)
  }
  const versus = run.rows.filter((r) => r.versus)
  if (versus.length) showVersus(versus)
  const priced = run.rows.filter((r) => r.costs)
  if (priced.length) showCosts(priced)
  const worlds = run.rows.filter((r) => r.world)
  if (worlds.length) showWorlds(worlds)
  for (const r of failed) {
    const p = document.createElement('p')
    p.className = 'bad'
    p.textContent = `${r.step} ${r.target ?? ''}: ${r.error}`
    main.append(p)
  }
  buttons()
}

function begin(plan) {
  forget()
  const run = { id: `${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}-${crypto.randomUUID().slice(0, 4)}`, plan, start: Date.now(), next: 0, rows: [] }
  save(run)
  return execute(run)
}

/** Is this page in the build? `bench/afterglow/page.mjs` makes the original of Afterglow, and most builds do not have it. */
const has = (path) => fetch(path, { method: 'HEAD' }).then((r) => r.ok, () => false)

async function buttons() {
  for (const [plan, { button, note, needs }] of Object.entries(PLANS)) {
    if (needs && !await has(needs)) continue
    const b = document.createElement('button')
    b.textContent = button
    b.dataset.plan = plan
    if (plan !== 'final') b.className = 'more'
    b.onclick = () => begin(plan)
    const p = document.createElement('p')
    p.textContent = note
    main.append(b, p)
  }
}

stop.onclick = () => { drop(); location.replace(location.pathname) }

const auto = query.get('auto') === 'wold' ? 'slumberfell' : query.get('auto') // `wold`: a link from before 2026-12-29.
const old = unfinished()
/** A tap keeps the screen on. */
const tap = (text, answers) => { progress.hidden = false; return ask(text, answers, keepAwake) }
if (old && PLANS[old.plan] && (query.has('slice') || goesOn(old, performance.getEntriesByType('navigation')[0]?.type) || await tap('The test isn\'t finished yet. Tap Continue, then leave the phone alone until the page says Done.', ['Continue', 'Start over']) === 'Continue')) execute(old)
else if (PLANS[auto]) {
  // `?auto=main` starts with no tap, for a test in Safari on the Mac. A phone needs one tap, or it can go to sleep in the test.
  if (navigator.maxTouchPoints && await keepAwake() !== 'on') await tap('Tap Start and do what the page says.', ['START'])
  begin(auto)
}
else {
  progress.hidden = true
  main.innerHTML = '<h1>Test this device</h1><p>Pick a test. The page plays our games and times every frame. The results go only to the computer that serves this page.</p>'
  buttons()
}
