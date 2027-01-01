// Browser events have no time in the game. They affect the next tick.
// [code, down], [knob, value], ['screen', the list of `game.open`] or [id, x, y, width, height, down].
// x and y are fractions. A contact of the mouse has one value more: true.
export function applyInput(game, event) {
  if (typeof event[0] === 'number') game.pointer(...event)
  else if (typeof event[1] === 'number') game.tune(...event)
  else if (Array.isArray(event[1])) game.resize(event[1])
  else game.key(...event)
}

/** The events after which no key, signal or finger is down. `input` is the one of a snapshot. */
export const releases = ({ down, named, pointers, width, height }) => [
  [':lost', true], [':lost', false], ...down.map((code) => [code, false]), ...named.map((s) => [`:${s.name}`, false]),
  ...pointers.filter((p) => p.held).map((p) => [p.id, p.at.x, p.at.y, width, height, false, ...(p.mouse ? [true] : [])]),
]

/**
 * The knobs of a link, `?tune=spot=2,lamp=6.5`, as `[name, value]`. A value that is no number is NaN, which no knob takes.
 * A match has none: a device sends only its inputs, so a knob on one side makes two different worlds.
 */
export function knobsOf(search) {
  const query = new URLSearchParams(search)
  if (query.has('duel')) return []
  return (query.get('tune') ?? '').split(',').filter(Boolean).map((pair) => {
    const [name, value] = pair.split('=')
    return [name, value ? Number(value) : NaN]
  })
}

/** The signals that add up until the tick. */
export const MOTION = /^:(mouse[XY]|wheel)=/

/** Keys that also do something in the browser. F5, F11 and F12 stay with the browser. */
const TAKEN = /^(Arrow.*|Space|Tab|Backspace|Page.*|Home|End|Alt.*|Slash|Quote|F([1-4]|[6-9]|10))$/

const BUTTONS = ['A', 'B', 'X', 'Y', 'L', 'R', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right']

/** A stick with a round dead zone: a stick at rest is not at 0, and many sticks do not reach 1. A small push starts at 0. */
function stick(x = 0, y = 0) {
  const length = Math.hypot(x, y)
  const k = length < 0.15 ? 0 : Math.min((length - 0.15) / 0.8, 1) / length
  return [x * k, y * k]
}

const cents = (value) => Math.round(value * 100) / 100
/** A place as a part of the page: 0.01 of a pixel, so the log of a visit is small. */
const place = (value) => Math.round(value * 1e5) / 1e5

/** The most events of a log: half an hour with a finger that never rests. A longer run has no exact replay. */
const MOST = 100_000

/** `record`: keep a log of all events, for a replay. */
export function bindInput(canvas, game, { record = new URLSearchParams(location.search).has('record') } = {}) {
  const keys = new Set()
  const pointers = new Map()
  const pad = new Set()
  const ranges = new Map()
  const events = record ? [] : null
  const tuned = new Map()
  let seed
  let closed = false
  let cut = false // An event did not fit in the log.
  function send(event) {
    if (closed || game.stopped?.()) return // The browser releases a key or a finger after the player left, and after a trap nobody takes it.
    applyInput(game, event)
    if (typeof event[0] === 'string' && typeof event[1] === 'number') tuned.set(...event)
    if (events?.length < MOST) events.push([game.ticks(), ...event])
    else cut = true
  }
  const key = (code, down) => send([code, down])

  function change(set, code, down) {
    if (set.has(code) === down) return
    if (down) set.add(code)
    else set.delete(code)
    key(code, down)
  }

  /** The last thing that the player used: 'key', 'mouse', 'touch' or 'pad'. */
  let device = 'key'
  let escape = -1e4, given = -1e4 // When the last Escape of the keyboard came, and the last one that the end of a lock gave.

  for (const [type, down] of [['keydown', true], ['keyup', false]]) {
    addEventListener(type, e => {
      if (down && (e.metaKey || e.repeat)) return // The browser does not tell when a key goes up during Command.
      if (TAKEN.test(e.code) && !e.ctrlKey) e.preventDefault()
      if (down) device = 'key'
      if (down && e.code === 'Escape') {
        escape = performance.now()
        if (escape - given < 500) { given = -1e4; return } // The end of the lock gave this one.
      }
      change(keys, e.code, down)
    })
  }

  // The mouse that turns the view. The browser gives it only after a click or a key, and Escape always takes it back.
  const held = () => document.pointerLockElement === canvas
  const wants = () => !!canvas.requestPointerLock && !game.stopped?.() && !!game.asks?.().mouse
  let left = false // The left button is down.
  let fresh = true // It went down after the lock: the click that starts a game is not a shot.
  let asked = false // This press asked for the lock. The game does not get it.
  let tried = -1e4, refused = 0, away = false, freed = false

  function lock() {
    tried = performance.now()
    canvas.requestPointerLock()?.catch?.(() => {}) // `pointerlockerror` counts it.
  }

  function holdMouse() {
    const want = wants()
    if (!want) away = false
    if (held()) {
      if (!want) { freed = true; document.exitPointerLock() }
    } else if (want && !away && refused < 3 && (device === 'key' || device === 'mouse') && navigator.userActivation?.isActive && performance.now() - tried > 1300) lock() // Chrome refuses for 1.25 s after Escape.
  }

  document.addEventListener('pointerlockerror', () => { refused++ })
  document.addEventListener('pointerlockchange', () => {
    if (held()) {
      refused = 0
      asked = false
      fresh = !left
      for (const id of pointers.keys()) release(id)
      return
    }
    buttonsUp()
    if (!freed) {
      // The player pressed Escape or left the window. Chrome keeps this Escape for itself, Safari does not.
      away = true
      if (performance.now() - escape > 500) { given = performance.now(); pulse('Escape') }
    }
    freed = false
  })

  /** True if the mouse has no contact: it turns the view, or this click asks for that. */
  function turns(e) {
    device = 'mouse'
    left = (e.buttons & 1) > 0
    change(keys, 'MouseRight', (e.buttons & 2) > 0)
    change(keys, 'MouseMiddle', (e.buttons & 4) > 0)
    if (held()) {
      if (!left) fresh = true
      change(keys, 'MouseLeft', left && fresh)
      motion('mouseX', e.movementX)
      motion('mouseY', e.movementY)
      return true
    }
    if (asked) { asked = left; return true }
    if (e.type !== 'pointerdown' || !left || !wants()) return false
    away = false
    lock()
    // A browser that never gives the mouse must not take the clicks away.
    return asked = refused < 3
  }
  function buttonsUp() { for (const name of ['MouseLeft', 'MouseRight', 'MouseMiddle']) change(keys, name, false) }

  /** `mouseX`, `mouseY` and `wheel` add up until the tick. So they have no release. */
  function motion(name, value) { if (cents(value)) send([`:${name}=${cents(value)}`, true]) }

  function pointer(e) {
    const mouse = e.pointerType === 'mouse'
    if (!mouse && e.type === 'pointerdown') device = 'touch'
    if (e.type === 'pointerdown' && !held()) canvas.setPointerCapture(e.pointerId) // The release can come outside the canvas.
    if (mouse && turns(e)) return
    const id = e.pointerId
    const known = pointers.has(id)
    // A second button of the mouse has no event of its own: it changes `buttons` in a move.
    const down = mouse ? left : e.type === 'pointerdown' || (e.type === 'pointermove' && known)
    if (!down && !known && !(mouse && e.type === 'pointermove')) return
    const { left: x, top, width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    const point = [id, place((e.clientX - x) / width), place((e.clientY - top) / height), width, height]
    const kind = mouse ? [true] : []
    if (down) pointers.set(id, [point, kind])
    else pointers.delete(id)
    send([...point, down, ...kind])
  }
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) canvas.addEventListener(type, pointer)
  function release(id) {
    const [point, kind] = pointers.get(id) ?? []
    if (point) send([...point, false, ...kind])
    pointers.delete(id)
  }
  for (const type of ['lostpointercapture', 'pointercancel']) canvas.addEventListener(type, e => {
    if (pointers.has(e.pointerId)) pulse(':lost') // The player did not lift the finger, so it is not a tap.
    release(e.pointerId)
    if (e.pointerType === 'mouse' && !held()) { buttonsUp(); asked = false }
  })
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    // A wheel with steps gives 120 for each step in `wheelDeltaY`. Else: pixels, lines or pages.
    motion('wheel', e.wheelDeltaY && e.wheelDeltaY % 120 === 0 ? -e.wheelDeltaY / 120 : e.deltaY / [100, 3, 1][e.deltaMode])
  }, { passive: false })

  /** A part of a gamepad with a range, as a signal: ':padX=-0.53'. The keys of the gamepad stay on or off. */
  function range(name, value) {
    const v = cents(value)
    if ((ranges.get(name) ?? 0) === v) return
    if (v) device = 'pad'
    ranges.set(name, v)
    send([`:${name}=${v}`, true])
  }

  /** A signal or a key for one tick. `Input.lost` and `Input.away` read `:lost` and `:away`. */
  function pulse(name) {
    send([name, true])
    send([name, false])
  }

  /** No key, finger or stick stays down. */
  function releaseAll() {
    pulse(':lost')
    for (const code of keys) change(keys, code, false)
    for (const id of pointers.keys()) release(id)
    for (const code of pad) change(pad, code, false)
    for (const name of ranges.keys()) range(name, 0)
  }

  addEventListener('blur', releaseAll)
  document.addEventListener('visibilitychange', () => { 
    if (!document.hidden) return
    releaseAll()
    pulse(':away')
  })

  const places = [undefined, undefined] // The two gamepads of the game, as places in `getGamepads`.
  function pads() {
    // A visible window can still get frames after blur. Keep the pads released.
    if (document.hidden || !document.hasFocus()) return []
    const all = navigator.getGamepads?.() ?? []
    // A gamepad keeps its place when the other one goes away.
    places.forEach((at, n) => { if (!all[at]) places[n] = undefined })
    for (let at = 0; at < all.length; at++) {
      const free = places.indexOf(undefined)
      if (all[at] && !places.includes(at) && free >= 0) places[free] = at
    }
    return places.map((at) => all[at])
  }

  function poll() {
    holdMouse()
    const found = pads()
    for (const [n, name] of ['pad', 'pad2'].entries()) {
      const p = found[n]
      const [x, y] = stick(p?.axes[0], p?.axes[1])
      const [rx, ry] = stick(p?.axes[2], p?.axes[3])
      range(`${name}X`, x)
      range(`${name}Y`, y)
      range(`${name}RX`, rx)
      range(`${name}RY`, ry)
      range(`${name}LT`, p?.buttons[6]?.value || 0)
      range(`${name}RT`, p?.buttons[7]?.value || 0)
      if (!p && !pad.size) continue
      for (let j = 0; j < BUTTONS.length; j++) {
        const axis = j < 12 ? 0 : (p?.axes[j < 14 ? 1 : 0] || 0) * (j % 2 ? 1 : -1)
        const down = !!p?.buttons[j]?.pressed || axis > 0.4
        if (down) device = 'pad'
        const prefix = n ? 'Pad2' : 'Pad'
        change(pad, prefix + BUTTONS[j], down)
        if (j >= 12) change(pad, `${prefix}Cross${BUTTONS[j]}`, !!p?.buttons[j]?.pressed) // The cross with no stick.
      }
    }
  }

  /** Shakes what the player holds. An iPhone has no such call, and neither has a mouse. */
  function rumble(strong, weak, seconds) {
    if (closed || document.hidden) return
    if (device === 'touch') navigator.vibrate?.(Math.round(seconds * 1000 * Math.max(strong, weak)))
    if (device !== 'pad') return
    const effect = { duration: seconds * 1000, strongMagnitude: strong, weakMagnitude: weak }
    navigator.getGamepads()[places[0]]?.vibrationActuator?.playEffect?.('dual-rumble', effect)?.catch(() => {})
  }

  return {
    /** No input reaches the game after this. */
    close() { closed = true },
    poll, key, rumble, releaseAll,
    /** A short press from before the game was open: { code } or { x, y, mouse } as fractions of the page. */
    press({ code, x, y, mouse }) {
      const { width, height } = canvas.getBoundingClientRect()
      for (const down of [true, false]) send(code ? [code, down] : [1, x, y, width, height, down, ...(mouse ? [true] : [])])
    },
    tune: (name, value) => send([name, value]),
    /** The page has a new size, or a new safe area. */
    resize: (screen) => send(['screen', screen]),
    reset(start) {
      keys.clear(); pointers.clear(); pad.clear(); ranges.clear()
      if (events) {
        events.length = 0
        cut = false
        for (const [name, value] of tuned) events.push([0, name, value])
      }
      seed = start
    },
    log(ticks = game.ticks()) {
      if (!events) throw Error('Open the page with ?record to save input')
      return { version: 2, seed, ticks, events: events.slice(), ...(cut ? { cut } : {}) }
    },
    step(ticks = 1, events = []) {
      for (const event of events) send(event)
      game.step(ticks)
    },
  }
}
