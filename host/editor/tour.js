// The first visit: three steps in the picture. A step ends when the person did it, so nobody must read a text to the end.
import { h } from './dom.js'

const SAVED = 'nullblood.edit.tour'
const touch = matchMedia('(pointer: coarse)').matches

export function createTour(ed, root) {
  const read = () => { try { return localStorage[SAVED] } catch { return 'done' } }
  if (read() || navigator.webdriver && !new URLSearchParams(location.search).has('tour')) return
  const steps = [
    ['pick', touch ? 'Tap a thing in the picture.' : 'Click a thing in the picture.', touch ? 'One finger looks around. Two fingers move and zoom.' : 'Pull the background to look around. The wheel goes near and far.'],
    ['move', 'Pull it to a new place.', 'The arrows move it in one direction. Undo takes each step back.'],
    ['play', 'Now press Play.', touch ? 'The button “Edit” brings you back to this place.' : 'Esc brings you back to this place.'],
  ]
  let at = 0
  const text = h('div')
  const box = h('div.tour', { role: 'status' }, text, h('button', { type: 'button', onclick: () => end() }, 'I know this'))
  const end = () => { box.remove(); ed.told = undefined; try { localStorage[SAVED] = 'done' } catch {} }
  const show = () => text.replaceChildren(h('span', {}, `${at + 1} of 3`), h('b', {}, steps[at][1]), h('p', {}, steps[at][2]))
  ed.told = (what) => {
    if (what !== steps[at][0]) return
    at++
    if (at === steps.length) end()
    else show()
  }
  show()
  root.append(box)
}
