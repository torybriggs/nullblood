// `?live`: the page follows the code. `tools/serve --live` builds a game after each change of its files. Then this page loads again
// and runs the same inputs with the new code, with no picture and no sound, up to the same tick. A fault of the build is a text on the page.
// Such a page starts with an empty save and writes none, so a run depends only on its inputs.
import { releases } from './input.js'

const notes = document.querySelector('output')

/** `run()` gives the log of now and the start values, or nothing if the game did not get so far. */
export function createLive(game, run) {
  const key = `nullblood/live/${game}`
  let last
  try {
    last = JSON.parse(sessionStorage.getItem(key)) ?? undefined
    sessionStorage.removeItem(key) // A tap after a fault starts from the title.
  } catch {}

  let known // The build of this page.
  const source = new EventSource(`/live?game=${game}`)
  source.onmessage = ({ data }) => {
    const { kind, id, text } = JSON.parse(data)
    if (kind === 'error') notes.textContent = text
    if (kind !== 'build') return
    notes.textContent = ''
    known ??= id
    if (known === id) return
    source.close()
    const next = run() ?? last
    try { if (next && !next.cut) sessionStorage.setItem(key, JSON.stringify(next)) } catch (e) { console.warn(`The run starts again: ${e.message}`) }
    location.reload()
  }
  source.onerror = () => { if (source.readyState === EventSource.CLOSED) console.warn('This page does not follow the code: start tools/serve with --live') }

  return {
    /** The run of the page before this one. */
    last,
    /** The inputs again. `controls` writes them in its new log. A run that stopped can have a key that is down. */
    replay(controls, game) {
      let at = 0
      const go = (tick) => { if (tick > at) controls.step(tick - at); at = Math.max(at, tick) }
      for (const [tick, ...event] of last.events) { go(tick); controls.step(0, [event]) }
      go(last.ticks)
      controls.step(0, releases(game.snapshot().input))
    },
  }
}
