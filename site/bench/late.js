// Late frames come with touch. This finds which part of the event path makes them: the same game runs with other listeners.
import { idle, measure, openGame } from './game.js'

const isTouch = (type) => /^(pointer|lostpointer|touch|click|gesture|contextmenu)/.test(type)
/** True for each listener of the game that stays. */
const KEEPS = {
  now: () => true,
  prevent: () => true, // One more listener, below, stops the gestures of Safari: double tap, long press, selection.
  input: (type, target) => !isTouch(type) || target?.localName === 'canvas', // No sound start, no buttons of the page, no screen lock.
  none: (type) => !isTouch(type), // Safari alone. The game does not react.
  // `blank` has no game at all: an empty layer, and one `requestAnimationFrame` that only notes the time.
}
const GESTURES = { tap: 'Tap fast, again and again', drag: 'Hold one finger down and move it in circles' }
/** The same case is at the start and the end, so that heat does not look like an effect. */
export const CASES = ['now-tap', 'now-drag', 'prevent-tap', 'input-tap', 'none-tap', 'blank-tap', 'now-tap']

/** Notes the time of each touch event of `win`. */
export function watchTouches(win, types = ['pointerdown', 'pointerup', 'pointercancel']) {
  const touches = []
  const add = win.addEventListener
  for (const type of types) add.call(win, type, () => touches.push(win.performance.now()), { capture: true, passive: true })
  return touches
}

export async function late(ctx, name, seconds) {
  const [variant, gesture] = name.split('-')
  if (variant === 'blank') return blank(ctx, GESTURES[gesture], seconds * 2.5)
  let touches
  const sound = {} // `prevent` is no repair if it stops the sound.
  const game = await openGame('labfeel', 'seed=1&quality=medium', (win) => {
    const { prototype } = win.EventTarget
    const add = prototype.addEventListener
    if (variant !== 'none') touches = watchTouches(win)
    if (variant === 'prevent') {
      add.call(win, 'touchend', () => { sound.active ||= win.navigator.userActivation?.isActive }, { capture: true, passive: true })
    }
    prototype.addEventListener = function (type, listener, options) {
      if (variant === 'prevent' && this?.localName === 'canvas' && !sound.prevented) {
        sound.prevented = true
        add.call(this, 'touchstart', (e) => e.preventDefault(), { passive: false })
      }
      if (KEEPS[variant](type, this)) add.call(this, type, listener, options)
    }
  })
  try {
    ctx.say(GESTURES[gesture])
    if (touches) while (!touches.length) await new Promise((resolve) => setTimeout(resolve, 50))
    else await new Promise((resolve) => setTimeout(resolve, 2000))
    const data = await measure(game, seconds, false, touches)
    return { errors: [...game.nullblood.errors], data: { ...data, touches: touches?.length, sound: { ...sound, state: game.nullblood.audio.state() }, zoomed: visualViewport.scale !== 1, scrolled: visualViewport.pageTop !== 0 } }
  } finally { await game.close() }
}

/** The proof for Safari alone: no canvas, no WebGPU, no listener. The person taps an empty layer. */
async function blank(ctx, text, seconds) {
  const layer = document.createElement('div')
  layer.className = 'pad'
  document.body.append(layer)
  try {
    ctx.say(text)
    await new Promise((resolve) => setTimeout(resolve, 2000))
    return await idle(seconds)
  } finally { layer.remove() }
}
