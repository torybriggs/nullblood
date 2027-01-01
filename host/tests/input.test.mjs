import test from 'node:test'
import assert from 'node:assert/strict'
import { bindInput, knobsOf, releases } from '../input.js'

const window = new EventTarget()
globalThis.addEventListener = window.addEventListener.bind(window)

test('a gamepad stays released while the window has no focus or the page is hidden', () => {
  let focused = false
  globalThis.location = { search: '' }
  globalThis.document = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => focused })
  const pad = { buttons: [{ pressed: true }], axes: [-1, 0] }
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
  const events = []
  const input = bindInput(new EventTarget(), { key: (...event) => events.push(event) })
  input.poll()
  assert.deepEqual(events, [])
  focused = true
  input.poll()
  input.poll()
  focused = false
  window.dispatchEvent(new Event('blur'))
  input.poll()
  const cycle = [[':padX=-1', true], ['PadA', true], ['PadLeft', true], [':lost', true], [':lost', false], ['PadA', false], ['PadLeft', false], [':padX=0', true]]
  assert.deepEqual(events.splice(0), cycle)
  focused = true
  input.poll()
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  input.poll()
  assert.deepEqual(events, [...cycle, [':away', true], [':away', false]])
})

test('a stick has a round dead zone and the triggers have a range', () => {
  const pad = { buttons: [], axes: [0.1, -0.1, 0, 0] }
  globalThis.document = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true })
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
  const events = []
  const input = bindInput(new EventTarget(), { key: (...event) => events.push(event) })
  input.poll()
  assert.deepEqual(events, [])
  pad.axes[0] = 0.3
  pad.buttons[7] = { pressed: true, value: 0.504 }
  input.poll()
  input.poll()
  assert.deepEqual(events, [[':padX=0.2', true], [':padY=-0.07', true], [':padRT=0.5', true], ['PadRT', true]])
  pad.axes = [0, 0, 0.7, 0.7]
  events.length = 0
  input.poll()
  // The full push to a corner has length 1.
  assert.deepEqual(events, [[':padX=0', true], [':padY=0', true], [':padRX=0.71', true], [':padRY=0.71', true]])
})

/** A page with a canvas, a mouse and a browser that can lock it. */
function mousePage(over = {}) {
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    requestPointerLock() { asked++; return Promise.resolve() },
  }, over)
  let asked = 0
  globalThis.document = Object.assign(new EventTarget(), {
    hidden: false, hasFocus: () => true, pointerLockElement: null, exitPointerLock: () => lock(null),
  })
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] })
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false } })
  const lock = (element) => { document.pointerLockElement = element; document.dispatchEvent(new Event('pointerlockchange')) }
  const events = []
  const game = { wants: true, key: (...e) => events.push(e), pointer: (...e) => events.push(e), asks: () => ({ mouse: game.wants }) }
  const mouse = (type, buttons, movementX = 0, movementY = 0) => canvas.dispatchEvent(Object.assign(new Event(type), {
    pointerType: 'mouse', pointerId: 1, clientX: 50, clientY: 50, buttons, movementX, movementY }))
  return { canvas, game, events, mouse, lock, asked: () => asked, take: () => events.splice(0), input: bindInput(canvas, game) }
}

test('a click gives the mouse to a game that wants it, and the click is no shot', () => {
  const { canvas, mouse, lock, asked, take } = mousePage()
  mouse('pointerdown', 1)
  assert.equal(asked(), 1)
  assert.deepEqual(take(), [])
  lock(canvas)
  mouse('pointermove', 1, 4, -2)
  mouse('pointerup', 0)
  assert.deepEqual(take(), [[':mouseX=4', true], [':mouseY=-2', true]])
  mouse('pointerdown', 1)
  mouse('pointermove', 3)
  mouse('pointerup', 0)
  assert.deepEqual(take(), [['MouseLeft', true], ['MouseRight', true], ['MouseRight', false], ['MouseLeft', false]])
})

test('Escape in a lock comes to the game one time, and the game can give the mouse back', () => {
  const { canvas, game, lock, input, take } = mousePage()
  lock(canvas)
  lock(null) // Chrome tells only this.
  assert.deepEqual(take(), [['Escape', true], ['Escape', false]])
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }))
  assert.deepEqual(take(), [])
  lock(canvas)
  game.wants = false
  input.poll()
  assert.equal(document.pointerLockElement, null)
  assert.deepEqual(take(), [])
})

test('a click that asks for the mouse gives no contact, also when it moves before the answer', () => {
  const { mouse, asked, take } = mousePage()
  mouse('pointerdown', 1)
  mouse('pointermove', 1)
  mouse('pointerup', 0)
  assert.deepEqual(take(), [])
  for (let i = 0; i < 3; i++) document.dispatchEvent(new Event('pointerlockerror'))
  mouse('pointerdown', 1)
  mouse('pointerup', 0)
  // A browser that always refuses gets one more question for each click, and the game gets the click.
  assert.deepEqual([asked(), take().length], [2, 2])
})

test('two fast presses of Escape are two, and the end of a lock releases each button', () => {
  const { canvas, mouse, lock, take } = mousePage()
  const escape = (type) => window.dispatchEvent(Object.assign(new Event(type), { code: 'Escape' }))
  for (let i = 0; i < 2; i++) { escape('keydown'); escape('keyup') }
  assert.equal(take().length, 4)
  lock(canvas)
  mouse('pointerdown', 2)
  lock(null)
  assert.deepEqual(take(), [['MouseRight', true], ['MouseRight', false]])
  mouse('pointerdown', 2)
  canvas.dispatchEvent(Object.assign(new Event('pointercancel'), { pointerType: 'mouse', pointerId: 1 }))
  assert.deepEqual(take(), [['MouseRight', true], ['MouseRight', false]])
})

test('a stick that stays pushed comes back after a reset', () => {
  const { input, take } = mousePage()
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [{ axes: [0, 0, 1, 0], buttons: [] }] })
  input.poll()
  take()
  input.reset(1)
  input.poll()
  assert.deepEqual(take(), [[':padRX=1', true]])
})

test('with no lock the left button is a contact and the other buttons are keys', () => {
  const { mouse, take } = mousePage({ requestPointerLock: undefined })
  mouse('pointermove', 0)
  mouse('pointerdown', 2)
  mouse('pointermove', 3)
  mouse('pointermove', 2)
  mouse('pointerup', 0)
  const at = [1, 0.5, 0.5, 100, 100]
  // The cursor, the right button, the left button down and up in moves, and the end of the right button.
  assert.deepEqual(take(), [[...at, false, true], ['MouseRight', true], [...at, true, true], [...at, false, true], ['MouseRight', false]])
})

test('a finger and a pen are no mouse, and the first tap or click of the page says what it was', () => {
  const { canvas, input, take } = mousePage({ requestPointerLock: undefined })
  for (const pointerType of ['touch', 'pen']) canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType, pointerId: 5, clientX: 50, clientY: 50 }))
  assert.deepEqual(take(), [[5, 0.5, 0.5, 100, 100, true], [5, 0.5, 0.5, 100, 100, true]])
  input.press({ x: 0.5, y: 0.5, mouse: true })
  input.press({ x: 0.5, y: 0.5, mouse: false })
  assert.deepEqual(take().map((e) => e.slice(5)), [[true, true], [false, true], [true], [false]])
})

test('the wheel gives steps', () => {
  const { canvas, take } = mousePage()
  const wheel = (init) => canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaMode: 0 }, init))
  wheel({ deltaY: 4, wheelDeltaY: -120 })
  wheel({ deltaY: -30, wheelDeltaY: 90 })
  wheel({ deltaY: 3, deltaMode: 1 })
  assert.deepEqual(take(), [[':wheel=1', true], [':wheel=-0.3', true], [':wheel=1', true]])
})

test('two gamepads keep their places, and a rumble goes to the first one', () => {
  const { input, take } = mousePage()
  const shakes = []
  const pad = (name) => ({ axes: [0, 0, 0, 0], buttons: [{ pressed: true }], vibrationActuator: { playEffect: (_, e) => { shakes.push([name, e.duration]); return Promise.resolve() } } })
  let pads = [null, pad('one'), pad('two')]
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads })
  input.poll()
  assert.deepEqual(take(), [['PadA', true], ['Pad2A', true]])
  input.rumble(1, 1, 0.1)
  assert.deepEqual(shakes, [['one', 100]])
  pads = [null, null, pads[2]]
  input.poll()
  assert.deepEqual(take(), [['PadA', false]])
})

test('the cross has its own names, and the left stick never presses them', () => {
  const { input, take } = mousePage()
  const pad = () => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) })
  const [one, two] = [pad(), pad()]
  let pads = [one, two]
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads })
  const keys = () => { input.poll(); return take().filter(([code]) => !/^:pad/.test(code)) }
  const cross = (p, button, pressed) => { p.buttons[button].pressed = pressed }

  one.axes[1] = -1
  assert.deepEqual(keys(), [['PadUp', true]], 'the stick alone')
  cross(one, 12, true)
  assert.deepEqual(keys(), [['PadCrossUp', true]], 'the cross while the stick holds the same side')
  one.axes[1] = 0
  assert.deepEqual(keys(), [], 'the cross still holds the side')
  cross(one, 12, false)
  assert.deepEqual(keys(), [['PadUp', false], ['PadCrossUp', false]], 'both go up')
  for (const [button, side] of [[12, 'Up'], [13, 'Down'], [14, 'Left'], [15, 'Right']]) for (const [p, name] of [[one, 'Pad'], [two, 'Pad2']]) for (const down of [true, false]) {
    cross(p, button, down)
    assert.deepEqual(keys(), [[name + side, down], [`${name}Cross${side}`, down]], 'the cross alone')
  }
  cross(one, 15, true)
  cross(two, 14, true)
  keys()
  pads = [one]
  assert.deepEqual(keys(), [['Pad2Left', false], ['Pad2CrossLeft', false]], 'the second gamepad goes away')
  input.releaseAll()
  assert.deepEqual(take(), [[':lost', true], [':lost', false], ['PadRight', false], ['PadCrossRight', false]], 'the page loses the focus')
})

test('a press from before the game is a short tap or a short key', () => {
  const { input, take } = mousePage()
  input.press({ x: 0.2, y: 0.8 })
  input.press({ code: 'Space' })
  assert.deepEqual(take(), [[1, 0.2, 0.8, 100, 100, true], [1, 0.2, 0.8, 100, 100, false], ['Space', true], ['Space', false]])
})

test('a contact of the mouse that the page ends is still one of the mouse, also in a snapshot', () => {
  const { mouse, input, take } = mousePage({ requestPointerLock: undefined })
  mouse('pointerdown', 1)
  input.releaseAll()
  assert.deepEqual(take().filter((e) => typeof e[0] === 'number').map((e) => e.slice(5)), [[true, true], [false, true]])
  const p = { id: 1, at: { x: 0.5, y: 0.5 }, held: true }
  assert.deepEqual(releases({ down: [], named: [], pointers: [{ ...p, mouse: true }, p], width: 9, height: 9 }).slice(2).map((e) => e.slice(5)), [[false, true], [false]])
})

test('the knobs of a link are numbers, and a fault is a value that no knob takes', () => {
  assert.deepEqual(knobsOf('?seed=2&tune=spot=2,lamp=-6.5'), [['spot', 2], ['lamp', -6.5]])
  assert.deepEqual(knobsOf('?tune=spot,lamp=,depth=deep'), [['spot', NaN], ['lamp', NaN], ['depth', NaN]])
  assert.deepEqual(knobsOf('?paused'), [])
})

test('a match ignores the knobs of a link, because the other device does not get them', () => {
  assert.deepEqual(knobsOf('?duel=1&tune=spot=2'), [])
  assert.deepEqual(knobsOf('?tune=spot=2&duel'), [])
})
