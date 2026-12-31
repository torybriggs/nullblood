// The work that a game page does for things that load, each with a name, so a record can say what was in a long frame.
// The work of a worker and of the sound decoder is not on the thread of the page. It is here too, because it can hold up the page from outside.
const round = (ms) => Math.round(ms * 10) / 10

const LARGE = 64 * 1024 // Bytes. A smaller write is in each frame.

/** Call it before the code of the game runs. `during(from, to)` gives the names of the work in that time, with its ms. */
export function watchWork(win) {
  const all = [], now = () => win.performance.now()
  const add = (what, from, to = now()) => { all.push({ what, from, to }) }
  /** Notes each call of a method. `name(args)` gives its name, or nothing. With `until` it ends when its promise does. */
  const time = (object, method, name, until = false) => {
    const real = object?.[method]
    if (!real) return
    object[method] = function (...args) {
      const what = name(args), from = now(), answer = real.apply(this, args)
      if (!what) return answer
      if (until) { const end = () => add(what, from); answer.then(end, end) } else add(what, from)
      return answer
    }
  }
  const size = (s) => (Array.isArray(s) ? s : [s?.width, s?.height]).slice(0, 2).join('x')
  time(win, 'fetch', ([file]) => `fetch ${`${file?.url ?? file}`.split('/').at(-1)}`)
  time(win, 'createImageBitmap', () => 'decode on the page', true)
  time(win.BaseAudioContext?.prototype, 'decodeAudioData', () => 'decode of a sound', true)
  time(win.GPUQueue?.prototype, 'copyExternalImageToTexture', ([, , s]) => `upload ${size(s)}`)
  time(win.GPUQueue?.prototype, 'writeBuffer', ([, , data, , bytes]) => (bytes ?? data.byteLength) >= LARGE && `write ${Math.round((bytes ?? data.byteLength) / 1024)} KB`)
  time(win.GPUCommandEncoder?.prototype, 'copyTextureToTexture', ([, , s]) => `copy ${size(s)}`)
  time(win.GPUDevice?.prototype, 'createTexture', ([desc]) => `new texture ${size(desc.size)}`)
  if (win.Worker) {
    const { Worker } = win
    win.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', () => { if (this.asked) add(this.asked.what, this.asked.from); this.asked = undefined })
      }
      postMessage(message, ...more) {
        if (message?.file) this.asked = { what: 'decode in the worker', from: now() }
        else if (message?.rows) this.asked = { what: 'cut in the worker', from: now() }
        super.postMessage(message, ...more)
      }
    }
  }
  return {
    during: (from, to) => all.filter((e) => e.to > from && e.from < to).map((e) => `${e.what} ${round(e.to - e.from)}`),
  }
}
