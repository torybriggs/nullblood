// The page: canvas, device, keys and clock. `window.nullblood` is the agent interface.
// `?paused` stops the clock, so only a script moves the game. `?seed=` and `?quality=` (0 to 3, or low to ultra) set the run,
// and `?scale=` sets the canvas pixels for each CSS pixel. `?tune=name=value,name=value` sets knobs of the game before its first picture. `?pace=0` keeps the size of the 3D picture. `?rewind=1` shows a bar to go back in time, `?stats` shows the speed (`?stats=0` hides it), and `?duel=1` starts a match with another device.
// `?edit` opens the level editor of a game with levels, and `?live` follows the code (`tools/serve --live`). To look for the cause of late frames:
// `?debug` turns on the debug menu (`debug.js`): F1, or the row in the pause. `?readback=0` removes the GPU times (`1` turns them on in a public copy, which has none), and `?telemetry=0` sends one record when the page goes away, not one each 10 s, and no inputs.
import { compilesApart, createHelpers, createMark } from './apart.js'
import { createAudio } from './audio.js'
import { createDebug, debugText, EQUAL, plain } from './debug.js'
import { createDecoder, oneAtATime } from './gpu.js'
import { bindInput, knobsOf } from './input.js'
import { hasLeft, here, onLeave } from './leave.js'
import { errors, fail, firstTap, isStopped, keepAwake, bindBack, countHidden, noWebGPU, progress, ready, stop, hideControls, bindMute, followMenu, pictureCounts, showWait } from './page.js'
import { createSave } from './save.js'
import { createStats, wantsStats } from './stats.js'
import { createClock, reportSession } from './telemetry.js'
import { loadGame } from './wasm.js'

const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')
bindBack()
/** Where the session records go. `tools/pack` removes it: a public copy sends nothing and does not measure the GPU. */
const telemetry = document.querySelector('meta[name=telemetry]')?.content
/** `tools/pack` puts a hash in the names of the program and of the folder of the game files, and the page says them. So a page never gets a file of another version. */
const [program = 'game.wasm', folder = 'assets'] = document.querySelector('meta[name=files]')?.content.split(' ') ?? []

/** Optional features, in the order of the bits of `Caps.from_words` in `engine/gfx/gpu.blood`. */
const FEATURES = ['indirect-first-instance', 'float32-filterable', 'rg11b10ufloat-renderable', 'shader-f16', 'subgroups']
const BC = 'texture-compression-bc'
/**
 * Facts about the browser with no feature name, as the bits after `FEATURES`.
 * WebKit runs a pixel shader for each sample: one triangle on the full screen took 1.55 ms with 1 sample and 5.85 ms with 4
 * (Safari 26.6), for each format and with or without depth and resolve. Chrome runs it one time for a pixel inside a triangle.
 * The third bit is `direct_draws`. Only the desktop host sets it (`native/src/gpu.c`). The last one is a feature: it came after the others.
 */
const FACTS = [() => navigator.vendor.startsWith('Apple'), (adapter) => adapter.info.isFallbackAdapter, () => false, isHandheld, (adapter) => adapter.features.has(BC)]
/** A phone or a tablet: the finger is the first pointer. */
function isHandheld() { return matchMedia('(pointer: coarse)').matches }
/** The limits that Blood gets, in the order of `Caps.from_words`. */
const CAPS = [
  'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupStorageSize', 'maxStorageBuffersPerShaderStage',
  'maxStorageBufferBindingSize', 'maxTextureDimension2D', 'maxColorAttachmentBytesPerSample', 'maxSampledTexturesPerShaderStage',
]
const QUALITY = ['low', 'medium', 'high', 'ultra']
const LIMITS = [...CAPS, 'maxComputeWorkgroupSizeX', 'maxComputeWorkgroupSizeY', 'maxComputeWorkgroupSizeZ', 'maxBufferSize']

let helpers // The workers that compile shaders in the first visit, in Safari only.

async function start() {
  const hidden = countHidden()
  let running // `?live`: gives the run of now, for the page after this one.
  // First of all, so that a fault in the start of the game does not stop it. With `?edit`, the editor listens itself.
  const follow = telemetry && query.has('live') && !['edit', 'paused', 'rewind', 'duel'].some((k) => query.has(k))
    ? (await here(import('./live.js'))).createLive(location.pathname.split('/').at(-2), () => running?.()) : undefined
  let save = EQUAL.some((k) => query.has(k)) ? undefined
    : createSave(location.pathname.split('/').at(-2), { calm: matchMedia('(prefers-reduced-motion: reduce)').matches, language: navigator.language,
      onFull: (letters) => fail(`This browser has no more room for your progress (${letters.toLocaleString('en')} letters). What you do from now on may be gone at your next visit.`) })
  // The player can select a quality in a game: 1 is low. It counts at the start only, so a new one loads the page again.
  // With no wish: medium on a phone or a tablet, high on a computer.
  const wish = save?.quality() ?? 0
  const asked = query.get('quality') ?? QUALITY[wish - 1] ?? (isHandheld() ? 'medium' : 'high')
  const quality = QUALITY.includes(asked) ? QUALITY.indexOf(asked) : Number(asked) || 0
  const debugStart = debugText(location.search, location.pathname.split('/').at(-2))
  const ask = () => here(navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }))
  const adapter = await ask() ?? await ask() // Chrome on Linux gives nothing directly after its start.
  if (!adapter) { noWebGPU(); return }
  // A device gives only what the page asks for. A renderer must also work without these.
  const requiredFeatures = ['timestamp-query', BC, ...FEATURES].filter((f) => adapter.features.has(f))
  const requiredLimits = Object.fromEntries(LIMITS.filter((l) => adapter.limits[l]).map((l) => [l, adapter.limits[l]]))
  const compiled = createMark(location.pathname.split('/').at(-2), [document.querySelector('meta[name=build]')?.content, quality, plain(debugStart.text), navigator.userAgent].join(' '))
  const known = compiled.known()
  helpers = compilesApart(navigator.vendor, query.get('compile')) && !known ? createHelpers({ requiredFeatures, requiredLimits }) : undefined
  onLeave(() => helpers?.end())
  const device = await here(adapter.requestDevice({ requiredFeatures, requiredLimits }).then((made) => {
    onLeave(() => made.destroy())
    return made
  }))
  const caps = [
    FEATURES.reduce((bits, f, i) => bits | (device.features.has(f) ? 1 << i : 0), 0) | FACTS.reduce((bits, is, i) => bits | (is(adapter) ? 1 << FEATURES.length + i : 0), 0),
    ...CAPS.map((l) => Math.min(device.limits[l], 0xffffffff)),
  ]
  device.addEventListener('uncapturederror', (e) => fail(e.error.message))
  device.lost.then((info) => { helpers?.end(); stop(`The GPU device is lost: ${info.message}`) })

  // Canvas pixels for each CSS pixel. A phone has 3, which is more than a 3D game can fill.
  const scale = Number(query.get('scale')) || Math.min(devicePixelRatio, 2)
  // A turn by 180 degrees moves the safe area but keeps the size.
  let moved = false
  for (const type of ['resize', 'orientationchange']) addEventListener(type, () => { moved = true })
  let told // The screen of a replay. The canvas then has that size, not the size of the page.
  const obey = ([width, height]) => Object.assign(canvas, { width, height })
  /** Fits the canvas to the page. The answer is true if the size or the safe area can be different. */
  const fit = () => {
    if (told) return false
    const turned = moved
    moved = false
    const width = Math.max(1, Math.round(canvas.clientWidth * scale))
    const height = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width === width && canvas.height === height) return turned
    canvas.width = width
    canvas.height = height
    return true
  }
  fit()
  const screen = () => {
    const css = getComputedStyle(document.documentElement)
    const safe = ['top', 'right', 'bottom', 'left'].map((edge) => parseFloat(css.getPropertyValue(`--safe-${edge}`)) || 0)
    return [canvas.width, canvas.height, scale, ...safe]
  }
  const context = canvas.getContext('webgpu')
  context.configure({ device, format: 'bgra8unorm', viewFormats: ['bgra8unorm-srgb'], alphaMode: 'opaque' })
  // Safari keeps the last three pictures of a canvas after the page ends. With one pixel 9 MB stay for each visit of Gilt, not 28 MB.
  onLeave(() => { canvas.width = canvas.height = 1; context.unconfigure() })

  const clock = createClock()
  const decoder = createDecoder(device, context, fail, (id, buffer) => game.result(id, buffer), {
    folder,
    oneByOne: oneAtATime(adapter.info, navigator.platform, query.get('compile')), helpers,
    timing: query.has('readback') ? query.get('readback') !== '0' : telemetry !== undefined, mark: clock.mark, past: () => past,
  })
  onLeave(decoder.close)
  // The page time in ms at the end of each step of the start. `hidden` is the time before the first picture in which nobody saw the page.
  const load = {}
  // The start of a game can stop the page for seconds. So the still must be on the screen first. A hidden page draws no frame: do not wait long.
  const frame = () => new Promise(requestAnimationFrame)
  const poster = document.querySelector('#still img')
  const seen = (poster ? poster.decode().then(() => { load.still = performance.now() }).catch(() => {}) : Promise.resolve()).then(frame).then(frame)
  const shown = Promise.race([seen, new Promise((done) => setTimeout(done, 250))])
  const audio = createAudio(fail, (id) => game.result(0, new Uint32Array([id]).buffer), folder)
  onLeave(audio.close)
  bindMute(audio.mute)
  const file = fetch(program).then((r) => r.arrayBuffer())
  // The first sound output of a page can hold it for 0.2 s. While the game downloads, nothing moves, so nobody sees that.
  if (!query.has('paused')) shown.then(audio.prepare).catch(() => {}) // Early only. The first touch tries again and reports a failure.
  let wasm = await here(file)
  load.download = performance.now()
  hideControls()
  let game = await here(loadGame(wasm, decoder.run, (state, cues) => {
    if (cues.length) clock.mark('sound')
    audio.send(state, past?.quiet || quiet ? new Uint8Array() : cues)
  }, (...shake) => { if (!past?.quiet && !quiet) controls.rumble(...shake) }))
  let quiet = false // Old ticks run again.
  let past // `?rewind=1`: the time machine and its bar. Without it, the page does not load them.
  if (query.has('rewind')) {
    game = (await here(import('./past.js'))).withPast(game, { decoder })
    past = game.past
    onLeave((await here(import('./rewind.js'))).createBar(past))
  }
  // A game for two. The relay is on our server, which also takes the records, so a public copy has no match. Two people cannot go back in time.
  if (telemetry && game.exports.nullblood_link_open && !past && !query.has('paused')) {
    const duel = await here(import('./duel.js'))
    if (!query.has('duel')) duel.offer()
    else game = duel.withPartner(game, `${location.origin.replace('http', 'ws')}/duel?room=${encodeURIComponent(query.get('duel'))}`, fail)
  }
  // The level editor (`editor/editor.js`). `tools/pack` names the games of a public copy that have it. There it keeps the levels in the browser.
  let edit
  if ((telemetry || document.querySelector('meta[name=editor]')) && game.exports.nullblood_level_kinds) {
    if (query.has('edit')) {
      edit = await here(import('./editor/editor.js').then((m) => m.createEditor(game, { canvas, fail, server: !!telemetry })))
      game = edit.game
    } else if (!query.has('paused')) await here(import('./editor/offer.js'))
  }
  onLeave(game.close)
  // Our own address has the report button, which needs all inputs from the start.
  const reports = telemetry && !['paused', 'duel', 'edit'].some((k) => query.has(k)) && !past // The log does not have the changes of the editor.
  load.compile = performance.now()
  await here(shown)
  // From here to the open game nothing waits: an input before that has no game to go to. `firstTap` keeps it.
  const controls = bindInput(canvas, game, reports ? { record: true } : {})
  let firstMs = query.get('pace') === '0' ? -1 : 0
  onLeave(controls.close)
  let ticks = 0 // After a trap, the game cannot tell it any more.
  let begun // What the game got at its start, for an exact replay.
  const reset = (seed = 1, start = {}) => {
    decoder.reset()
    audio.reset()
    begun = { screen: start.screen ?? screen(), saved: start.saved ?? '', debug: start.debug ?? debugStart.text }
    game.open(seed, quality, begun.screen, caps, begun.debug)
    decoder.firstDraw() // `View.open` is over.
    game.paceStart(firstMs)
    controls.reset(seed)
    for (const [name, value] of start.knobs ?? []) { // As inputs before the first tick, so a log has them.
      try { controls.tune(name, value) } catch (e) { if (e.trap) throw e; fail(`?tune: ${e.message}`) }
    }
    if (begun.debug) game.draw(0) // The rows of the debug menu come from the first picture.
    if (start.saved) game.recall(start.saved)
  }
  // Another page can save while this one loads. Then this one writes nothing more, and it loads again when it is up.
  addEventListener('storage', (e) => { if (save?.changed(e)) loaded.then(() => location.reload(), () => {}) })
  const loaded = here(decoder.load(() => {
    if (follow?.last) {
      reset(follow.last.seed, follow.last.start)
      quiet = true
      follow.replay(controls, game)
      controls.resize(screen())
      quiet = false
      ticks = game.ticks()
    } else reset(Number(query.get('seed') ?? 1), { saved: save?.read(), knobs: knobsOf(location.search) })
    if (firstTap() && !query.has('paused')) controls.press(firstTap())
    running = () => {
      if (!isStopped()) controls.releaseAll()
      return { ...controls.log(ticks), start: begun }
    }
    game.draw(0) // A view can make its last pipelines when it draws first.
    load.open = performance.now()
    onLeave(() => { if (!isStopped()) save?.flush(game) }) // Before this there is no game to ask.
  }, progress).then(() => { if (!isStopped()) save?.started() }, (e) => {
    if (!save?.failed((e.trap || e.told) && !isStopped())) throw e
    console.error(`The game starts again without its save: ${e.message}`)
    helpers?.end()
    location.reload()
    return new Promise(() => {})
  }))
  await loaded
  while (decoder.waits()) { // The first picture needs a file (`Gpu.need_file`), so the next one is the first that a person sees.
    await here(decoder.enough())
    game.draw(0)
  }
  load.pipelines = performance.now()
  /** The pipelines that the first picture did not use. They come after it. */
  const rest = (polite) => here(decoder.finish(polite)).then(() => { load.rest = performance.now(); compiled.keep() })

  /** How long one picture keeps the GPU busy, for the first size on a phone: 4 at the title, before the other pipelines compile. */
  let measures = false
  const measure = async () => {
    if (firstMs !== 0 || quality > 1) return
    measures = true
    try {
      const away = hidden()
      await here(device.queue.onSubmittedWorkDone())
      const from = performance.now()
      for (let i = 0; i < 4; i++) game.draw(0)
      await here(device.queue.onSubmittedWorkDone())
      const ms = (performance.now() - from) / 4
      if (pictureCounts(ms, away, hidden())) firstMs = ms
      game.paceStart(firstMs)
    } catch (e) { if (!e.trap) throw e } finally { measures = false } // After a trap the next frame tells it, and the button for a report still comes.
  }

  let store
  try { store = localStorage } catch {} // A private page can refuse it.
  const stats = !query.has('paused') && wantsStats(location.search, store) ? createStats(() => QUALITY[quality], canvas) : undefined
  const debug = debugStart.text && !query.has('paused') ? createDebug(debugStart, game, { facts, picture: () => window.nullblood.capture(), fail }) : undefined
  let built // The hash of the code.
  let held = false // The player writes a report.
  const live = (now) => {
    if (hasLeft() || isStopped()) return
    requestAnimationFrame(live)
    try {
      if (held) { clock.pause(); return } // A gamepad must not play the game behind the sheet.
      controls.poll()
      const waits = decoder.waits()
      showWait(waits)
      if (waits || measures) { clock.pause(); return } // A new part of the picture compiles, or it needs a file. The game stands still, and the next frame has no tick.
      if (fit()) controls.resize(screen())
      const from = performance.now()
      if (decoder.compiled()) game.disturb()
      clock.run(now, game.frame)
      clock.size(game.pace())
      followMenu(game.asks())
      ticks = game.ticks()
      debug?.step(now)
      stats?.(now, performance.now() - from, decoder.times().gpuMs, game.sceneSize())
      if (save?.poll(game, now) && save.quality() !== wish && !query.has('quality')) location.reload()
    } catch (e) { stop(e.message) }
  }
  /** `timer.js` explains `gpuMs` and `gpuRawMs`. They stay empty without `timestamp-query`. `submits` is for one frame. */
  const perf = () => ({
    ...(debug ? { debug: debug.text } : {}), // The values of a person can make a picture slow or fast.
    ...clock.summary(), ...decoder.times(), loadMs: { hidden: hidden(), ...load }, shaders: { known, workers: 0, ...helpers?.report() },
    gpuObjects: decoder.count(), memory: game.exports.memory.buffer.byteLength, firstPictureMs: firstMs, ticks,
    ...(game.stopped() ? {} : { // A game after a trap answers nothing, and the record of its error must still go out.
      renderScale: game.pace(), sceneWidth: game.sceneSize()[0], sceneHeight: game.sceneSize()[1], ticks: game.ticks(), droppedTicks: game.dropped(), skins: game.skins(),
      // The sum of all bytes that the game asked for since its start. It never goes down. The memory in use is `memory`.
      heapAskedBytes: Number(game.exports.nullblood_heap_bytes()),
    }),
  })
  /** What the debug menu shows of the device. */
  function facts() {
    const { gpuMs } = decoder.times()
    return {
      ...(built ? { build: built.slice(0, 12) } : {}), device: `${navigator.platform} ${innerWidth} x ${innerHeight}`, gpu: env.adapter, memory: game.exports.memory.buffer.byteLength,
      ...Object.fromEntries(Object.entries(gpuMs ?? {}).map(([name, ms]) => [`gpu:${name}`, ms.toFixed(2)])),
    }
  }
  const env = {
    game: location.pathname.split('/').at(-2), browser: navigator.userAgent, adapter: `${adapter.info.vendor} ${adapter.info.architecture}`,
    fallback: adapter.info.isFallbackAdapter, quality, scale,
  }
  // Ends when all pipelines are there. A measurement of the frame time starts after it.
  const { promise: settled, resolve: settle } = Promise.withResolvers()
  settled.then(() => edit?.ready())
  if (query.has('paused')) { // A picture has only the game. A script gets the page when all of it is there.
    await here(device.queue.onSubmittedWorkDone())
    load.frame = performance.now()
    settle(rest())
    await settled
    document.body.dataset.busy = ''
    ready()
  } else {
    requestAnimationFrame(live)
    requestAnimationFrame(() => here(device.queue.onSubmittedWorkDone()).then(() => {
      ready()
      decoder.limit()
      load.frame = performance.now()
      load.hidden = hidden()
      settle(measure().then(() => rest(true)))
    }))
    keepAwake()
    /** The code that runs. A replay needs the same one. */
    const build = (telemetry || (debug && crypto.subtle)) && crypto.subtle.digest('SHA-256', wasm).then((d) => Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''))
    let records
    if (debug && build) build.then((hash) => { built = hash })
    if (reports) Promise.all([build, settled.then(() => import('./visit.js'))]).then(([hash, visit]) => { built = hash; records = visit.records }, (e) => console.warn(`The inputs stay here: ${e.message}`))
    if (telemetry) reportSession(telemetry, () => ({
      env: { ...env, width: canvas.width, height: canvas.height }, ...perf(), gpuMeanMs: decoder.meanTimes(), audio: audio.latest(), errors, build: built, ...place(),
    }), query.get('telemetry') !== '0', clock.mark, (known) => records?.(controls.log(ticks), known, { game: env.game, build: built, start: begun, quality, scale }) ?? [])
    document.addEventListener('visibilitychange', () => {
      clock.pause()
      if (document.hidden && !hasLeft() && !isStopped()) save?.flush(game) // A phone can end a hidden page with no word.
    })
    if (reports) settled.then(() => import('./report.js')).then(({ createReport }) => {
      createReport({ address: '/report', wasm, build, hold: (on) => { held = on; if (!on) controls.releaseAll() }, moment })
      wasm = undefined
    }).catch((e) => console.warn(`There is no report button: ${e.message}`))
    for (const [type, name] of [['pointerdown', 'tap down'], ['pointerup', 'tap up']]) addEventListener(type, () => clock.mark(name), { capture: true, passive: true })
  }

  /** Where the player is: what the game says of itself, its hash, and how many inputs came before this. `cut`: some of them did not fit in the log. */
  function place() {
    if (isStopped() || game.stopped()) return {}
    const { events, cut } = reports ? controls.log(ticks) : {}
    return { state: JSON.parse(game.state()), hash: game.hash(), inputs: events?.length, cut }
  }

  /** What a report has: the inputs from the start, and the state, the picture and the speed of now. */
  async function moment() {
    if (fit()) controls.resize(screen())
    let log, picture
    try {
      log = window.nullblood.log()
      picture = await window.nullblood.capture()
    } catch (e) { // The game stopped. One frame has 8 ticks at most, so the replay stops there too.
      log = { ...controls.log(ticks + 8), game: env.game, quality, scale, stopped: e.message }
    }
    return { log: { ...log, start: begun }, picture, env: { ...env, width: canvas.width, height: canvas.height, language: navigator.language }, perf: isStopped() ? {} : perf(), errors: errors.slice() }
  }

  /** Draws a full picture: it waits for the pipelines and the files. Read the canvas at once, before another task takes the picture away. */
  async function still() {
    // A game that makes a pipeline in each frame is never done. A large picture comes in parts, and each part needs a frame.
    for (let i = 0, parts = 0; i < 9 && parts < 300;) {
      await decoder.finish()
      if (fit()) controls.resize(screen())
      game.draw(0)
      if (!decoder.waits() && !decoder.loads()) return
      if (decoder.loads()) parts++; else i++
      await decoder.arrive() // The next picture shows the files. A file can ask for the pictures in it.
    }
  }

  window.nullblood = {
    /**
     * A new run. It does not write over the save of the player. `start.saved` is the text of a save: without it, the save is empty.
     * `start.screen` is the screen of another device, as `game.open` in `wasm.js` takes it. The canvas has that size until the next `reset`,
     * or until a `screen` event of `step` gives another one.
     */
    reset(seed, start) {
      save = undefined
      told = start?.screen
      if (told) obey(told); else fit()
      reset(seed, start)
    },
    /** Gives the canvas the size of the page, but not in a run that has a screen of its own (`reset`, `step`). A `screen` event then tells the game. The live loop does both itself. */
    fit,
    step(ticks, events = []) {
      const turn = events.findLast((e) => e[0] === 'screen')
      if (turn) { told = turn[1]; decoder.after(() => obey(turn[1])) }
      controls.step(ticks, events)
    },
    draw: (alpha = 0) => game.draw(alpha),
    /** A page that draws with `step` and `draw` gives the time of each displayed frame here. The live loop does it itself. */
    pace: (ms) => game.pace(ms),
    key: controls.key,
    log: () => ({ ...controls.log(), game: env.game, quality, scale, start: begun, hash: game.hash(), final: game.snapshot() }),
    /** The game state. `tune` lists the values that `nullblood.tune(name, value)` can change. */
    state: () => ({ ...JSON.parse(game.state()), tune: game.knobs() }),
    tune: controls.tune,
    /** A game with levels: the picture from another place, as the level editor sees it. `[x, y, z, target x, y, z, fov]`. */
    eye: (list) => game.lent('nullblood_level_eye', list),
    snapshot: game.snapshot,
    hash: game.hash,
    perf,
    /** The mean GPU time of each pass since the last call. The record of a live page calls it too. */
    gpuMean: decoder.meanTimes,
    past,
    edit,
    get link() { return game.link },
    audio,
    env,
    settled,
    still,
    /** The canvas as a PNG data URL. It also waits for the GPU errors. */
    async capture() {
      await still()
      const image = canvas.toDataURL('image/png')
      await device.queue.onSubmittedWorkDone()
      return image
    },
    /** Resolves when the GPU has finished all submitted work. */
    idle: () => device.queue.onSubmittedWorkDone(),
    errors,
  }
}

window.ready = start().catch((e) => { helpers?.end(); fail(e.message); throw e })
