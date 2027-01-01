// The debug menu (`engine/debug`) as the page sees it. `?debug` turns it on, and this device keeps that; `?debug=0` turns it off.
// `?debug=bloom=2;shadows=0.5` starts with these values and keeps nothing: for a capture, a play and a measurement. Such a page never reads
// the values of a person. The menu gives its settings as one text, `name=value;name=value`, and the page saves it for each game.

const ON = 'nullblood.debug'
/** The links of the pages that a tool drives, and of those that must be equal each time. They have no save and no values of a person, so a run depends only on its inputs. */
export const EQUAL = ['paused', 'seed', 'tune', 'record', 'rewind', 'live', 'duel', 'edit']

/** The settings without what counts for one load only: the place of the player, and the mark of a changed game. */
export const plain = (text) => text.split(';').filter((part) => !part.startsWith('@')).join(';')

/** The text for the start of the game, or '' when debug is off. `keeps`: a new text stays on this device. */
export function debugText(search, game, storage = () => localStorage, session = () => sessionStorage) {
  const query = new URLSearchParams(search), asked = query.get('debug')
  const store = (at, text) => { try { if (text === undefined) return storage().getItem(at) ?? ''; storage().setItem(at, text) } catch {} return '' } // A private page can refuse it.
  const equal = EQUAL.some((k) => query.has(k))
  const key = `nullblood/${game}.debug`
  let once // The page loads again for a new value: the player comes back to the same place, one time.
  try { once = session().getItem(key); session().removeItem(key) } catch {}
  const carry = (text) => { try { session().setItem(key, text) } catch {} }
  if (asked?.includes('=')) {
    const text = plain(asked)
    return { text: once && plain(once) === text ? once : text, keeps: false, carry }
  }
  if (equal) return { text: asked === null || asked === '0' ? '' : 'on=1', keeps: false }
  if (asked !== null) store(ON, asked === '0' ? '0' : '1')
  if (store(ON) !== '1') return { text: '', keeps: false }
  return { text: once || plain(store(key)) || 'on=1', keeps: true, save: (text) => store(key, text), carry }
}

const SAVE = 1, RESTART = 2, COPY = 4, CAPTURE = 8
const EVERY = 250 // ms between two reports of the facts.
const clean = (value) => `${value}`.replace(/[;=]/g, ' ')

/** Call the answer after each frame. `facts()` gives an object of names and values, and `picture()` the canvas as a data URL. */
export function createDebug(start, game, { facts, picture, fail }) {
  let last = 0, text = start.text
  const step = (now) => {
    let news = ''
    if (now - last > EVERY) {
      last = now
      news = Object.entries(facts()).map(([name, value]) => `${name}=${clean(value)}`).join(';')
    }
    const { bits, answer } = game.debug(news)
    if (!bits) return
    if (bits & (SAVE | RESTART)) { text = plain(answer); start.save?.(text) }
    if (bits & COPY) copy(answer)
    if (bits & CAPTURE) picture().then((image) => save(image, 'nullblood.png'), (e) => fail(e.message))
    if (bits & RESTART) {
      start.carry(answer)
      if (start.keeps) { location.reload(); return }
      const url = new URL(location.href)
      url.searchParams.set('debug', text)
      location.replace(url)
    }
  }
  return { step, get text() { return text } }
}

/** A browser can refuse the clipboard. Then the text shows, selected, and goes away with a tap beside it. */
function copy(text) {
  Promise.resolve().then(() => navigator.clipboard.writeText(text)).catch(() => {
    const box = document.createElement('textarea')
    box.value = text
    box.readOnly = true
    box.style.cssText = 'position:fixed;z-index:9;inset:20% 8% auto;height:30%;font:14px monospace'
    box.onblur = () => box.remove()
    document.body.append(box)
    box.focus()
    box.select()
  })
}

function save(image, name) {
  const link = document.createElement('a')
  link.href = image
  link.download = name
  link.click()
}
