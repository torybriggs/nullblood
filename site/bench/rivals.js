// Afterglow and its original (three.js, WebGL 2) behind one interface, so that no measurement can treat them differently.
// Both ride the same stored keys, one frame of 1/60 s at a time, slow motion included. The sine of Blood and of the browser is
// not equal in the last bit, so the bikes move apart in a long ride. At these places they are less than 1 m apart.
// `frame`: one full frame, two steps of the ride and the picture. `redraw`: the same picture again.
// `wait` ends when the graphics card has done all work.

/** The five places: the ride, and the frame of it. After the last one comes the finish of the first level with its fireworks. */
export const PLACES = [
  { id: 'windfarm', name: 'Wind farm', ride: 'first-light', number: 1, tick: 900 },
  { id: 'quarry', name: 'Quarry', ride: 'night-shift', number: 5, tick: 1200 },
  { id: 'city', name: 'City', ride: 'high-water', number: 7, tick: 1500 },
  { id: 'summit', name: 'Summit', ride: 'thunderhead', number: 11, tick: 1560 },
  { id: 'finish', name: 'Finish', ride: 'first-light', number: 1, tick: 1675 },
]
export const STEPS = ['low', 'medium', 'high', 'ultra']

/** How a game makes soft edges, in words. `filter`: the last pass finds the edges in the finished picture. */
const edgesOf = ({ samples, filter }) => (samples > 1 ? `${samples} samples for each pixel` : filter ? '1 sample and a filter in the last pass' : '1 sample, hard edges')

/**
 * Reads how the port draws, from its calls: its soft edges, and the size of the 3D picture, which can be smaller than the canvas.
 * Use it before the game starts. `part.z` of `Controls` in engine/post/grade.blood turns the filter on.
 */
export function watchPicture(win) {
  const FILTER = 72, picture = { samples: 1, filter: false, drawn: undefined }, sizes = new WeakMap(), scenes = new WeakSet()
  const wrap = (type, name, make) => { const real = win[type].prototype[name]; win[type].prototype[name] = make(real) }
  wrap('GPUTexture', 'createView', (real) => function (...a) { const view = real.apply(this, a); sizes.set(view, this); return view })
  wrap('GPUCommandEncoder', 'beginRenderPass', (real) => function (desc) {
    const pass = real.call(this, desc)
    if (desc.label === 'scene') {
      const target = sizes.get([...desc.colorAttachments][0].view)
      scenes.add(pass)
      picture.drawn = [target.width, target.height]
      picture.samples = target.sampleCount
    }
    return pass
  })
  wrap('GPURenderPassEncoder', 'setViewport', (real) => function (x, y, width, height, ...depth) {
    if (scenes.has(this)) picture.drawn = [width, height].map(Math.round)
    return real.call(this, x, y, width, height, ...depth)
  })
  wrap('GPUQueue', 'writeBuffer', (real) => function (buffer, offset, memory, from = 0, ...size) {
    if (buffer.label === 'grade' && offset === 0) picture.filter = new Float32Array(memory, from + FILTER, 1)[0] > 0
    return real.call(this, buffer, offset, memory, from, ...size)
  })
  return picture
}

/** The keys of a ride, frame by frame. `take(n)` gives the changes that are due before frame `n`. */
function reader(events) {
  let next = 0
  return (n) => {
    const from = next
    while (events[next]?.[0] <= n) next++
    return events.slice(from, next).map(([, ...event]) => event)
  }
}

export function original(win = window) {
  const game = win.__game, { renderer, game: app } = game.parts(), gl = renderer.gl.getContext(), pixel = new Uint8Array(4)
  const HANDS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Space: 'surge', ShiftLeft: 'surge', KeyX: 'hop', KeyK: 'hop' }
  let held, take, n
  const driver = () => ({
    throttle: held.has('up') ? 1 : 0, brake: held.has('down') ? 1 : 0, lean: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
    surge: held.has('surge'), hop: held.has('hop'), respawn: false,
  })
  const keys = () => { for (const [code, down] of take(n++)) if (HANDS[code]) held[down ? 'add' : 'delete'](HANDS[code]) }
  return {
    open(place, events) {
      held = new Set()
      take = reader(events)
      n = 0
      game.begin(place.ride, [])
      app.driver = driver
      // In slow motion, the port takes a step when its time starts and the original when its time ends. One step apart gives another ride.
      app.acc = (1 - 1e-6) / 120
    },
    /** `ratio`: canvas pixels for each CSS pixel. The original has its own limit for each step: 1, 1.5 and 2. */
    quality(step, ratio) {
      game.look(step)
      if (ratio) renderer.setQuality({ ...renderer.quality, ratio })
    },
    /** Rides without the draw calls. */
    skip() {
      renderer.draw = () => {}
      this.frame()
      delete renderer.draw
    },
    frame() {
      keys()
      game.film()
      // The live loop of the game does this. `film` does not.
      if (app.screen === 'ride' && app.curr.phase === 'finished' && app.curr.phaseTime > 1.3) app.screen = 'result'
    },
    redraw: () => renderer.draw(0, 0),
    // To read a pixel is the only sure way to wait for the card in WebGL. The original does it too.
    async wait() {
      renderer.gl.setRenderTarget(null)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    },
    /** The time of a displayed frame. Auto then can make the picture smaller, as in a real ride. */
    pace(ms, cpu) { app.graphics.frame(ms, cpu) },
    place() {
      const { bike: { chassis }, time, crashes, phase } = app.curr
      return { x: chassis.x, y: chassis.y, time, crashes, finished: phase === 'finished' }
    },
    size: () => [gl.drawingBufferWidth, gl.drawingBufferHeight],
    edges: () => edgesOf({ samples: renderer.quality.samples }),
    drawn() { return this.size() }, // Its scale changes the canvas.
    /** What the game uses now. After `quality` it is not its own choice. */
    look() {
      const { preset, limit } = app.graphics.info
      return { step: preset, scale: renderer.quality.scale, limit }
    },
  }
}

/** `picture` comes from `watchPicture`. */
export function port(win = window, picture = undefined) {
  const { nullblood } = win
  let take, n
  return {
    open(_place, events) {
      take = reader(events)
      n = 0
      nullblood.reset(1)
    },
    quality() {}, // The page query sets it.
    skip: () => nullblood.step(1, take(n++)),
    frame() {
      nullblood.step(1, take(n++))
      nullblood.draw()
    },
    redraw: () => nullblood.draw(),
    wait: () => nullblood.idle(),
    pace: (ms) => nullblood.pace(ms),
    place() {
      const { x, y, time, crashes, finished } = nullblood.state()
      return { x, y, time, crashes, finished }
    },
    size() {
      const { width, height } = win.document.querySelector('canvas')
      return [width, height]
    },
    edges: () => edgesOf(picture),
    /** The size of the 3D picture in pixels. The words on the screen have the size of the canvas. */
    drawn: () => picture.drawn,
    look: () => ({ step: STEPS[nullblood.env.quality], scale: nullblood.perf().renderScale, limit: 0 }),
  }
}

/** These frames before a place also draw, because the effects of the port move only then: lamps, fireworks, text. */
const WARM = 180

/** Rides to a place. Both games must be there with no crash, or the two pictures do not show the same thing. */
export async function ride(game, place, plays, warm = WARM) {
  game.open(place, plays[place.ride])
  for (let i = 0; i < place.tick; i++) {
    if (i < place.tick - warm) { game.skip(); continue }
    game.frame()
    if (i % 12 === 0) await game.wait() // Each wait costs a turn of the browser, and a long queue costs memory.
  }
  const at = game.place()
  if (at.crashes || at.finished !== (place.id === 'finish')) throw Error(`${place.id}: the ride is not correct: ${JSON.stringify(at)}`)
  return at
}
