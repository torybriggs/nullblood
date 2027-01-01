// What surrounds the game on the page: the loading state, the error text, and the habits of a phone.

import { hasLeft } from './leave.js'

const notes = document.querySelector('output')
export const errors = []

/** Reports an error to the console, to `nullblood.errors` and to the person who plays. A page that the player left has none. */
export function fail(message) {
  if (hasLeft()) return
  errors.push(message)
  console.error(message)
  if (errors.length <= 5) notes.textContent += `${message}\n\n`
  document.querySelector('#wait')?.remove()
}

let stopped = false
export const isStopped = () => stopped

/** Ends the loop. A phone can lose the GPU in the background, so a tap starts the page again. */
export function stop(message) {
  if (stopped) return
  stopped = true
  fail(`${message}\n\nTap or click to start again.`)
  // A tap on the report button must not lose what it reports.
  addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.flag, .report')) location.reload() })
}

/** Says why a browser cannot start a game, in words for the person who plays. */
export function noWebGPU() {
  document.body.dataset.state = 'refused'
  document.querySelector('#why').textContent = isSecureContext
    ? 'This browser can’t run this game. It needs a graphics feature called WebGPU. On an iPhone or iPad, update to iOS or iPadOS 26 or later. On a Mac, use Chrome, or Safari 26 or later. On Windows or Android, try Chrome or Edge.'
    : 'This address isn’t secure, so the browser has turned off WebGPU, which the game needs. In the address bar, change http to https.'
  errors.push('This browser has no WebGPU')
  console.error(errors.at(-1))
}

let most = 0
/**
 * Shows how much of the first picture is ready, 0 to 1. The page moves the first third of the line by itself, while the game opens.
 * The first picture can need more than it said, and the line never goes back.
 */
export function progress(part) {
  const line = document.querySelector('#wait i')
  if (!line || part < most) return
  most = part
  line.style.animation = 'none'
  line.style.transform = `scaleX(${0.3 + 0.7 * part})`
}

let waits = true // The first picture is not on the screen yet.
let early // The first tap or key before the game is open.
/** A tap or a key during the wait counts: the game starts with it. A ring at that place says so at once. */
function hear(e) {
  if (!waits || e.button > 0 || e.repeat || e.metaKey || e.ctrlKey || e.target.closest?.('a, button')) return
  early ??= e.code ? { code: e.code } : { x: e.clientX / innerWidth, y: e.clientY / innerHeight, mouse: e.pointerType === 'mouse' }
  const ring = document.querySelector('#tap')
  if (!ring) return
  if (!e.code) Object.assign(ring.style, { left: `${e.clientX}px`, top: `${e.clientY}px` })
  ring.hidden = false
}
for (const type of ['pointerdown', 'keydown']) addEventListener(type, hear, { capture: true })

/** The tap or the key that came before the game was open. From then on the game gets them itself. */
export const firstTap = () => early

/** Takes the loading state away. Call it when the first frame is on the screen. */
export function ready() {
  waits = false
  document.body.dataset.state = 'play'
  setTimeout(() => { for (const old of document.querySelectorAll('#still, #wait, #tap')) old.remove() }, 400) // The canvas needs 0.3 s to cover it.
}

let since, line // When a wait in play started, and the sign for a long one.
/** Call it in each frame. A game that stands still for more than a second shows a small moving line, so that nobody takes it for a fault. */
export function showWait(on) {
  if (!on) { since = undefined; line?.remove(); line = undefined; return }
  since ??= performance.now()
  if (line || performance.now() - since < 1000) return
  line = Object.assign(document.createElement('div'), { id: 'wait', className: 'again' })
  line.append(document.createElement('i'))
  document.body.append(line)
}

/** Counts the time in ms that the page is hidden, from now on. A hidden page draws no frame, so a start behind another app looks slow. */
export function countHidden() {
  let total = 0, since = document.hidden ? performance.now() : undefined
  document.addEventListener('visibilitychange', () => {
    if (since !== undefined) total += performance.now() - since
    since = document.hidden ? performance.now() : undefined
  })
  return () => Math.round(total + (since === undefined ? 0 : performance.now() - since))
}

/**
 * Does the time `ms` of the first picture count for the first size? `before` and `after` are the hidden time of the page around the measurement.
 * A page that was in the background measures too much (`docs/devices.md`). Then only a very long time counts, and the size starts normal.
 */
export const pictureCounts = (ms, before, after) => before === after && (!before || ms > 100)

/** Keeps the screen on while a person plays. The browser ends the lock when the page is hidden. */
export function keepAwake() {
  if (!navigator.wakeLock) return
  let lock = null
  const ask = () => {
    if (document.hidden || (lock && !lock.released)) return
    navigator.wakeLock.request('screen').then((l) => { lock = l }, () => {}) // A low battery refuses it.
  }
  addEventListener('pointerup', ask)
  addEventListener('keydown', ask)
  document.addEventListener('visibilitychange', () => { if (lock) ask() })
}

/** The link back and the sound button go away while a person plays. They return after 4 s with no input. */
export function hideControls() {
  const held = new Set()
  let timer
  const busy = () => {
    document.body.dataset.busy = ''
    clearTimeout(timer)
    if (!held.size) timer = setTimeout(() => { delete document.body.dataset.busy }, 4000)
  }
  const down = (id) => { held.add(id); busy() }
  const up = (id) => { held.delete(id); busy() }
  addEventListener('pointerdown', (e) => { if (e.target.localName === 'canvas') down(e.pointerId) })
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if (held.has(e.pointerId)) up(e.pointerId) })
  addEventListener('keydown', (e) => { if (e.code !== 'KeyM' || !letters) down(e.code) })
  addEventListener('keyup', (e) => { if (held.has(e.code)) up(e.code) })
  addEventListener('blur', () => { held.clear(); busy() })
}

/** A game with a menu of its own shows the way back there. While the menu is open, the sound button is in the right top corner. The debug menu hides all buttons of the page. */
export function followMenu({ menu, open, debug, leaves, next, letters: ours = true }) {
  const { dataset } = document.body
  for (const [name, on] of [['menu', menu], ['open', open], ['debug', debug]]) if (on !== name in dataset) { if (on) dataset[name] = ''; else delete dataset[name] }
  if (leaves && !leaving) leave(next)
  leaving = leaves
  letters = ours
}
let leaving = false
let letters = false // The key M belongs to the page, not to the game (`Asks.letters`). Before the first picture nobody knows, so M does nothing.

/** Goes to the game `next` of this site. Without a name, or if the site has no such game, it goes to the gallery. */
export async function leave(next) {
  const there = /^[a-z0-9-]+$/.test(next) && await fetch(`../${next}/`, { signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false)
  if (there) location.href = `../${next}/`
  else document.querySelector('.back').click()
}

/** The link back goes through the history when the gallery is the page before, so the gallery keeps its place. A new tab has no page before. */
export function bindBack() {
  document.querySelector('.back').addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || history.length < 2 || document.referrer !== new URL('../', location.href.replace(/[?#].*/, '')).href) return
    e.preventDefault()
    history.back()
  })
}

/** The sound button and the M key, if the game does not take it. All games on this site keep the same choice. */
export function bindMute(mute) {
  const button = document.querySelector('.sound')
  const saved = 'nullblood.muted'
  const read = () => { try { return localStorage[saved] === '1' } catch { return false } } // A private page can refuse storage.
  const set = (off) => {
    button.setAttribute('aria-pressed', String(!off))
    mute(off)
    try { localStorage[saved] = off ? '1' : '0' } catch {}
  }
  let off = read()
  if (off) set(off)
  const turn = () => { off = !off; set(off) }
  button.addEventListener('click', () => { turn(); button.blur() }) // Without the blur, Space would press the button again.
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && letters && !e.repeat && !e.metaKey && !e.ctrlKey) turn() })
}

// CSS stops the scroll, the zoom of a double tap and the selection. Safari also zooms with two fingers.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault())
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false })
