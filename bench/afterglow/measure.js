// Runs in the page, for `compare.mjs`. The same steps and the same clock for both games, and both games are open at the same time.
import { openOriginal, openPort, show } from './versus.js'
import { PLACES, ride, STEPS } from './rivals.js'

/** Counts draw calls and triangles of one frame at the graphics interface, below both engines. */
function count(win, frame) {
  const seen = { calls: 0, triangles: 0, indirect: 0 }, undo = []
  const wrap = (type, name, note) => {
    const real = type?.prototype[name]
    if (!real) return
    type.prototype[name] = function (...a) { note(...a); return real.apply(this, a) }
    undo.push(() => { type.prototype[name] = real })
  }
  const add = (vertices, instances = 1) => { seen.calls++; seen.triangles += Math.floor(vertices / 3) * instances }
  wrap(win.WebGL2RenderingContext, 'drawArrays', (_mode, _first, n) => add(n))
  wrap(win.WebGL2RenderingContext, 'drawElements', (_mode, n) => add(n))
  wrap(win.WebGL2RenderingContext, 'drawArraysInstanced', (_mode, _first, n, k) => add(n, k))
  wrap(win.WebGL2RenderingContext, 'drawElementsInstanced', (_mode, n, _type, _at, k) => add(n, k))
  for (const type of [win.GPURenderPassEncoder, win.GPURenderBundleEncoder]) {
    wrap(type, 'draw', add)
    wrap(type, 'drawIndexed', add)
    // The graphics card has the number of triangles, so the page cannot count them.
    for (const name of ['drawIndirect', 'drawIndexedIndirect']) wrap(type, name, () => { seen.calls++; seen.indirect++ })
  }
  frame()
  for (const back of undo) back()
  return seen
}

const at = (list, p) => +list.toSorted((a, b) => a - b)[Math.floor(p * list.length)].toFixed(3)

/** `n` pieces of work, then one wait for the card. ms for one piece. */
async function batch(game, n, work) {
  const from = performance.now()
  for (let i = 0; i < n; i++) work()
  await game.wait()
  return (performance.now() - from) / n
}

/** How much to measure. A picture that the processor draws takes about one second on all cores, so that case has one place and few pictures. */
const MUCH = { places: PLACES, warm: 180, least: 4, first: 8, rounds: 3, batches: 3, rides: 4, frames: 15, turns: 40 }
const FEW = { places: PLACES.slice(0, 1), warm: 4, least: 1, first: 1, rounds: 2, batches: 1, rides: 1, frames: 2, turns: 4 }

/** All places, for one canvas size in pixels and one step of quality. `image` gives a picture of each place too. */
export async function compare({ size, quality, engines, image, few }) {
  const m = few ? FEW : MUCH
  const plays = (await (await fetch('/bench/plays.json')).json()).afterglow.rides
  const css = document.createElement('style')
  css.textContent = `iframe { position: fixed; left: 0; top: 0; border: 0; width: ${size[0] / devicePixelRatio}px; height: ${size[1] / devicePixelRatio}px }`
  document.head.append(css)
  const sessions = {}, out = {}
  try {
    // The original first: the start of the port must not wait behind its own measurement of the card.
    if (engines.includes('original')) sessions.original = await openOriginal()
    if (engines.includes('port')) sessions.port = await openPort(`&pace=0&scale=${devicePixelRatio}&quality=${quality}`)
    for (const name of engines) out[name] = { rows: [], images: {} }
    for (const place of m.places) {
      const rows = {}
      for (const name of engines) {
        const { game } = sessions[name]
        show(sessions, name)
        // The best that the original has is High.
        game.quality(name === 'original' && !STEPS.slice(0, 3).includes(quality) ? 'high' : quality, devicePixelRatio)
        const spot = await ride(game, place, plays, m.warm)
        await game.wait()
        rows[name] = { place: place.id, at: spot, size: game.size(), pictures: [], rides: [] }
        if (game.size().some((v, i) => Math.abs(v - size[i]) > 1)) throw Error(`${name}: the canvas is ${game.size()}, not ${size}`)
        // Only in this task has the canvas its picture.
        if (image) { game.redraw(); out[name].images[place.id] = await small(sessions[name].win.document.querySelector('canvas')) }
      }
      // In turn, so that a change of the load is equal for both.
      for (let round = 0; round < m.rounds; round++) for (const name of engines) {
        const { game } = sessions[name], row = rows[name]
        show(sessions, name)
        await batch(game, m.first, () => game.redraw())
        row.n ??= Math.max(m.least, Math.min(60, Math.round(100 / await batch(game, m.first, () => game.redraw()))))
        for (let i = 0; i < m.batches; i++) row.pictures.push(await batch(game, row.n, () => game.redraw()))
      }
      for (let round = 0; round < m.rides; round++) for (const name of engines) rows[name].rides.push(await batch(sessions[name].game, m.frames, () => sessions[name].game.frame()))
      for (const name of engines) {
        const { game, win } = sessions[name], { pictures, rides, n, ...row } = rows[name]
        const counted = count(win, () => game.frame())
        await game.wait()
        // The main thread, one frame in each turn of the browser. A wait after each frame keeps the queue empty.
        const work = [], { turns } = m, spent = await window.processorTime?.()
        for (let i = 0; i < turns; i++) {
          await new Promise(requestAnimationFrame)
          const from = performance.now()
          game.frame()
          work.push(performance.now() - from)
          await game.wait()
        }
        const processesMs = spent && +((await window.processorTime() - spent) * 1000 / turns).toFixed(2)
        out[name].rows.push({ ...row, pictureMs: at(pictures, 0.5), rideMs: at(rides, 0.5), cpuMs: at(work, 0.5), cpuP95Ms: at(work, 0.95), processesMs, ...counted })
      }
    }
    for (const name of engines) {
      Object.assign(out[name], { edges: sessions[name].game.edges(), drawn: sessions[name].game.drawn() })
      out[name].gpuMemoryMB = Math.round(sessions[name].memory().gpu / 2 ** 20)
      if (sessions[name].errors.length) throw Error(`${name}: ${sessions[name].errors[0]}`)
    }
    return { ...out, agent: navigator.userAgent }
  } finally { for (const s of Object.values(sessions)) await s.close() }
}

/** The canvas as a JPEG of 1600 pixels or less. The 2D copy starts in this task. */
function small(canvas) {
  const copy = document.createElement('canvas'), k = Math.min(1, 1600 / canvas.width)
  copy.width = Math.round(canvas.width * k)
  copy.height = Math.round(canvas.height * k)
  const context = copy.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(canvas, 0, 0, copy.width, copy.height)
  return copy.toDataURL('image/jpeg', 0.86)
}
