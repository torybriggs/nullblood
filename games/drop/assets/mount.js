// Puts the live drop in an element of any page: `mount(element, { still })`. The game page of the host cannot do this: its canvas is not
// transparent, it takes each finger, and it has buttons and sound. The parts of the host that run the program are the same.
// The element needs a size with the shape 9 : 11. The still picture is an `<img>` that is already in the element, or `still` is its address.
// - The program is ready before the still shows: the opening starts from an empty ground. A page can hide its `<img>` for a short time:
//   `#drop img { animation: late 0.9s step-end } @keyframes late { from { visibility: hidden } }`.
// - It is late: the still shows, and the live drop starts in the same pose.
// - Less motion, no WebGPU or a fault: the still shows and stays.
// Another program can use it: see the options of `mount`. `games/live` has more than one piece.
import { createDecoder } from '../gpu.js'
import { loadGame } from '../wasm.js'

/** The tick of the rest pose (`REST` in `world.blood`), and one more: a picture is between two ticks. */
export const REST = 109
/** For `Caps.from_words`: WebKit runs a pixel shader for each sample (`FACTS` in `host/main.js`). The rest are the limits that each device has. */
const caps = [navigator.vendor.startsWith('Apple') ? 1 << 5 : 0, 256, 16384, 8, 134217728, 8192, 32, 16]
/** The still shows if the drop is not live at this time after the start of the visit, in ms. */
const LATE = 900
const FILL = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;'
/** A piece starts when it is this near to the screen, and it gives all back when it is this far, in CSS pixels. */
const NEAR = 1600, FAR = 3200
/** A piece below the first screen opens when the visitor sees this part of it, or a smaller part for this time in ms. */
const SEEN = 0.4, SOON = 300
/** The program makes its form in this part of the time between two frames. The page keeps the rest. */
const WORK = 0.25
/** Only the drop takes a finger. The corners of its box stay free for the links of the page. */
const FORM = 'polygon(45% 2%, 58% 16%, 73% 38%, 81% 56%, 80% 72%, 70% 85%, 50% 91%, 29% 86%, 18% 74%, 14% 60%, 19% 42%, 33% 16%)'

/**
 * - `program`, `piece`: the address of the program from this file, and the seed that opens the piece.
 * - `rest`: the tick after the opening, in the pose of the still. `form`: the part of the box that takes a finger.
 * - `hover`: the mouse moves it without a press. `tap`: a press does something, and nothing turns. It is the name of the button for a screen reader.
 * - `below`: it is not on the first screen. It starts when it is near the screen, and its opening waits for the visitor.
 * - `scale`: canvas pixels for a CSS pixel. A phone has 3, and WebKit pays for each sample of each pixel.
 * - `timing`: measure the GPU, for a test.
 *
 * The answer has `ready` (undefined until the piece starts), `stop()` and, when it runs, `live`: the canvas, the program and the decoder.
 */
export function mount(element, options = {}) {
  const { still, below = false } = options
  if (getComputedStyle(element).position === 'static') element.style.position = 'relative'
  let picture = element.querySelector('img')
  const show = () => {
    if (!picture && still) {
      picture = Object.assign(new Image(), { src: still, alt: '', draggable: false })
      picture.style.cssText = FILL
      element.append(picture)
    }
    if (picture) Object.assign(picture.style, { animation: 'none', visibility: 'visible' })
  }
  const hide = () => { if (picture) Object.assign(picture.style, { animation: 'none', visibility: 'hidden' }) }
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const life = new AbortController() // Until `stop`.
  let run // The start that counts. It ends with a leave, a fault or `stop`, and it gives back all that it holds.
  const drop = { live: undefined, ready: undefined, stop() { life.abort(); end(); show() } }

  function end() {
    run?.abort()
    run = drop.live = undefined
  }

  function begin() {
    end()
    if (life.signal.aborted) return Promise.resolve()
    if (calm.matches || !navigator.gpu) { show(); return Promise.resolve() }
    const mine = run = new AbortController(), { signal } = mine
    const failed = (e) => {
      if (signal.aborted) return
      console.warn(`The drop stands still: ${e.message ?? e}`)
      end()
      show()
    }
    // The still of a piece below shows from the start: a visitor can come before the piece is ready.
    const late = below ? show() : setTimeout(show, LATE - performance.now())
    signal.addEventListener('abort', () => clearTimeout(late))
    /** Runs when the first picture can show. True if the visitor sees the still. */
    const seesStill = () => {
      clearTimeout(late)
      // If nobody sees the still of a piece below, it goes, and the opening starts from an empty ground.
      const seen = !!picture && getComputedStyle(picture).visibility === 'visible' && (!below || onScreen(element))
      if (!seen) hide() // Its delay in the style of the page must not end over the opening.
      return seen
    }
    return (async () => {
      await pageReady()
      signal.throwIfAborted()
      const live = await start(element, options, { failed, seesStill, signal })
      signal.throwIfAborted()
      drop.live = live
      // The still goes when the live picture is on the screen: both show for two frames, so there is no empty frame between them.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      if (!signal.aborted) hide()
    })().catch(failed)
  }

  const listen = { signal: life.signal }
  // Safari keeps the GPU memory of a page that the player left. So the drop ends there, and it starts again if the page comes back.
  addEventListener('pagehide', () => { end(); show() }, listen)
  let near = !below
  const again = () => { if (near) drop.ready = begin() }
  addEventListener('pageshow', (e) => { if (e.persisted) again() }, listen)
  calm.addEventListener('change', again, listen)
  again()
  border(element, NEAR, life.signal, (inside) => { if (inside && !near) { near = true; again() } })
  border(element, FAR, life.signal, (inside) => { if (!inside && near) { near = false; end(); show() } })
  return drop
}

const onScreen = (element) => { const { top, bottom } = element.getBoundingClientRect(); return bottom > 0 && top < innerHeight }

/** Calls `act` when the element comes nearer to the screen than `margin`, and when it goes farther away. */
function border(element, margin, signal, act) {
  const eye = new IntersectionObserver((list) => act(list.at(-1).isIntersecting), { rootMargin: `${margin}px` })
  eye.observe(element)
  signal.addEventListener('abort', () => eye.disconnect())
}


/** The page comes first: the program loads when the page has all its own files. */
const pageReady = () => new Promise((done) => {
  const soon = () => (globalThis.requestIdleCallback ?? setTimeout)(() => done())
  if (document.readyState === 'complete') soon()
  else addEventListener('load', soon, { once: true })
})

async function start(element, { program = '../game.wasm', piece = 1, rest = REST, form = FORM, hover = false, tap = '', below = false, scale = Math.min(devicePixelRatio, 2), timing = false }, { failed, seesStill, signal }) {
  // What this start gives back at its end, the last first.
  const held = []
  const free = (f) => { try { f() } catch (e) { console.error(e) } }
  const hold = (f) => { if (signal.aborted) free(f); else held.push(f) }
  signal.addEventListener('abort', () => held.splice(0).reverse().forEach(free))

  const file = fetch(new URL(program, import.meta.url), { signal }).then((r) => { if (!r.ok) throw Error(`${program}: ${r.status}`); return r.arrayBuffer() })
  file.catch(() => {}) // The wait below reports it.
  const adapter = await navigator.gpu.requestAdapter() ?? await navigator.gpu.requestAdapter()
  signal.throwIfAborted()
  if (!adapter) throw Error('no GPU')
  const device = await adapter.requestDevice({ requiredFeatures: timing && adapter.features.has('timestamp-query') ? ['timestamp-query'] : [] })
  hold(() => device.destroy())
  signal.throwIfAborted()
  device.addEventListener('uncapturederror', (e) => failed(e.error))
  device.lost.then(failed)

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = `${FILL}visibility:hidden;`
  const place = document.createElement(tap ? 'button' : 'div')
  if (tap) { place.type = 'button'; place.ariaLabel = tap }
  // `pan-y`: a finger that goes up or down scrolls the page. The browser then takes the finger away from the drop.
  place.style.cssText = `${FILL}pointer-events:auto;${tap ? 'background:none;border:0;padding:0;outline-offset:-6px;' : ''}clip-path:${form};touch-action:pan-y;cursor:${tap ? 'pointer' : hover ? 'default' : 'grab'};user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;`
  const context = canvas.getContext('webgpu')
  context.configure({ device, format: 'bgra8unorm', viewFormats: ['bgra8unorm-srgb'], alphaMode: 'premultiplied' })
  hold(() => { canvas.width = canvas.height = 1; context.unconfigure() })
  const decoder = createDecoder(device, context, failed, (id, buffer) => game.result(id, buffer), { timing })
  hold(() => decoder.close())
  const game = await loadGame(await file, decoder.run)
  hold(() => game.close())
  signal.throwIfAborted()

  element.append(canvas)
  hold(() => { canvas.remove(); place.remove() })
  const fit = () => {
    const width = Math.max(1, Math.round(canvas.clientWidth * scale)), height = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width === width && canvas.height === height) return false
    canvas.width = width
    canvas.height = height
    return true
  }
  const screen = () => [canvas.width, canvas.height, scale, 0, 0, 0, 0]
  fit()
  // The pipelines compile here, and the still can come in this time. So the start pose is a choice for after it.
  await decoder.load(() => {
    decoder.reset()
    game.open(piece, 1, screen(), caps)
    game.draw(0)
  })
  signal.throwIfAborted()
  // A program that makes its form first says `made: false` until then.
  const made = () => JSON.parse(game.state()).made !== false
  for (let before = 0; !made();) {
    const now = await new Promise(requestAnimationFrame)
    signal.throwIfAborted()
    const end = performance.now() + Math.min(before ? now - before : 0, 40) * WORK
    before = now
    do game.step(1)
    while (performance.now() < end && !made())
  }
  if (seesStill()) game.step(rest)
  if (fit()) game.resize(screen())
  game.draw(0)
  canvas.style.visibility = ''
  element.append(place)

  let seen = false, last = 0, asked = 0
  const frame = (now) => {
    asked = requestAnimationFrame(frame)
    try {
      if (fit()) game.resize(screen())
      // The first frame after a pause has no time, so nothing jumps.
      game.frame(last ? Math.min(now - last, 100) / 1000 : 0)
      last = now
    } catch (e) { failed(e) }
  }
  const pause = () => { cancelAnimationFrame(asked); asked = last = 0 }
  const wake = () => {
    if (!seen || document.hidden || signal.aborted) pause()
    else if (!asked) asked = requestAnimationFrame(frame)
  }
  const look = (inside) => { seen = inside; wake() }
  let opened = !below, soon
  const eye = new IntersectionObserver((list) => {
    const { isIntersecting, intersectionRatio } = list.at(-1)
    clearTimeout(soon)
    opened ||= intersectionRatio >= SEEN
    look(isIntersecting && opened)
    if (isIntersecting && !opened) soon = setTimeout(() => { opened = true; look(true) }, SOON)
  }, { threshold: [0, SEEN] })
  eye.observe(canvas)
  document.addEventListener('visibilitychange', wake, { signal })
  hold(() => { eye.disconnect(); clearTimeout(soon); pause() })
  touch(place, game, hover, !hover && !tap)
  return { canvas, game, decoder, draws: () => asked !== 0 }
}

/** One finger or the mouse. The program decides if it is a turn or a tap. With `hover`, the mouse holds the piece as long as it is over it. */
function touch(place, game, hover, turns) {
  let held, over = false // `over`: the mouse holds it without a press. A press of a finger or a pen is stronger.
  const free = (e) => hover && e.pointerType === 'mouse'
  const send = (e, down) => {
    const { left, top, width, height } = place.getBoundingClientRect()
    if (width && height) game.pointer(1, (e.clientX - left) / width, (e.clientY - top) / height, width, height, down, !hover && e.pointerType === 'mouse')
  }
  place.addEventListener('pointerenter', (e) => { if (free(e) && held === undefined) { held = e.pointerId; over = true; send(e, true) } })
  place.addEventListener('pointerleave', (e) => { if (free(e) && held === e.pointerId) { held = undefined; over = false; send(e, false) } })
  place.addEventListener('pointerdown', (e) => {
    if (held !== undefined && !(over && !free(e)) || e.button !== 0) return
    held = e.pointerId
    over = free(e)
    if (hover) return send(e, true)
    if (e.pointerType === 'mouse') place.setPointerCapture(held)
    if (turns) place.style.cursor = 'grabbing'
    send(e, true)
  })
  // A key on the button is a click without a pointer.
  place.addEventListener('click', (e) => { if (place.type === 'button' && e.detail === 0) { game.pointer(1, 0.5, 0.5, 1, 1, true); game.pointer(1, 0.5, 0.5, 1, 1, false) } })
  place.addEventListener('pointermove', (e) => { if (e.pointerId === held) send(e, true) })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) place.addEventListener(type, (e) => {
    if (e.pointerId !== held || free(e)) return
    held = undefined
    if (turns) place.style.cursor = 'grab'
    // The page took the finger for a scroll, or the pointer is lost: that is not a tap.
    if (type !== 'pointerup') { game.key(':lost', true); game.key(':lost', false) }
    send(e, false)
  })
}
