// The speed display: frames in a second, times and the size of the 3D picture. `?stats` turns it on and `?stats=0` off. All games on this
// site keep the choice. No finger can touch it, so it takes no input from a game.

const SAVED = 'nullblood.stats'
const WINDOW = 1000 // ms. The numbers are for the latest second.
const EVERY = 500 // ms between two changes of the text.

const LOOK = `
  .stats { position: fixed; z-index: 1; top: calc(var(--safe-top) + 64px); right: calc(var(--safe-right) + 12px); padding: 6px 8px; border-radius: 6px;
    background: #0C0C0CB0; color: #C9C4D6; font: 11px/1.45 ui-monospace, monospace; font-variant-numeric: tabular-nums; text-align: right; white-space: pre; pointer-events: none }
  @media (orientation: portrait) { .stats { top: calc(var(--safe-top) + 106px) } }
  .stats b { color: #FFC24A; font-size: 17px; line-height: 1.2 }
  .stats[data-late] b { color: #FF7A5C }`

/** Does the player want the display? `search` is the query of the page, `store` is `localStorage`. */
export function wantsStats(search, store) {
  const asked = new URLSearchParams(search).get('stats')
  try {
    if (asked !== null) store[SAVED] = asked === '0' ? '0' : '1'
    else return store[SAVED] === '1'
  } catch {} // A private page can refuse storage.
  return asked !== null && asked !== '0'
}

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length

/** `frames` has [time, interval, processor ms] for each frame of the latest second, `gpu` has its GPU times in ms, and `scene` and `canvas` are [width, height] in pixels. */
export function describe(frames, gpu, scene, canvas) {
  const intervals = frames.map((f) => f[1])
  const fps = 1000 / mean(intervals)
  const size = scene[0] ? `3D ${scene[0]}x${scene[1]} (${Math.round(scene[0] / canvas[0] * 100)}%)\n` : ''
  const parts = [`worst ${Math.max(...intervals).toFixed(1)} ms`, `${gpu.length ? `gpu ${mean(gpu).toFixed(1)}  ` : ''}cpu ${mean(frames.map((f) => f[2])).toFixed(1)} ms`, `${size}screen ${canvas[0]}x${canvas[1]}`]
  return { fps: Math.round(fps), late: fps < 57, text: parts.join('\n') }
}

/** Call the answer after each frame: its time, its processor ms, the latest GPU times and the size of the 3D picture. */
export function createStats(about, canvas) {
  const style = document.createElement('style')
  style.textContent = LOOK
  const box = document.createElement('div')
  box.className = 'stats'
  box.setAttribute('aria-hidden', 'true')
  const head = document.createElement('b'), body = document.createElement('span')
  box.append(head, '\n', body)
  document.body.append(style, box)
  let frames = [], gpu = [], last = 0, shown = 0, latest
  return (now, cpu, gpuMs, scene) => {
    const ms = now - last
    last = now
    if (ms > WINDOW) { frames = []; gpu = []; return } // The page was hidden, or this is the first frame.
    frames.push([now, ms, cpu])
    while (frames[0][0] < now - WINDOW) frames.shift()
    if (gpuMs !== latest && gpuMs.total !== undefined) {
      latest = gpuMs
      gpu.push([now, gpuMs.total])
    }
    while (gpu.length && gpu[0][0] < now - WINDOW) gpu.shift()
    if (now - shown < EVERY) return
    shown = now
    const { fps, late, text } = describe(frames, gpu.map((g) => g[1]), scene, [canvas.width, canvas.height])
    head.textContent = `${fps} fps`
    body.textContent = `${text}\n${about()}`
    box.toggleAttribute('data-late', late)
  }
}
