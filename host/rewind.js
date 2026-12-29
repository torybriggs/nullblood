// The bar of `?rewind=1`: a thin gold line at the bottom. Drag the drop to go back, release it to play from there.

import { SIGN } from './sign.js'

const LOOK = `
  .past { position: fixed; z-index: 1; bottom: calc(var(--safe-bottom) + 4px); left: calc(var(--safe-left) + 20px); right: calc(var(--safe-right) + 60px);
    height: 44px; opacity: 0.55; cursor: grab; touch-action: none; transition: opacity 0.2s }
  body:not([data-state=play]) .past { visibility: hidden }
  .past[data-held], .past:hover { opacity: 1 }
  .past i { position: absolute; left: 0; top: 21px; width: 100%; height: 2px; border-radius: 1px; background: #C9C4D638; transform-origin: 0 50% }
  .past i + i { background: #FFC24A; box-shadow: 0 0 8px #FFC24A80 }
  .past svg { position: absolute; left: -8px; top: 8px; width: 16px; filter: drop-shadow(0 0 6px #FFC24AA0); transition: scale 0.15s; transform-origin: 50% 70% }
  .past[data-held] svg { scale: 1.5 }
  .past b { position: absolute; left: -40px; width: 80px; top: -24px; text-align: center; color: #FFC24A; font: 500 14px/1 system-ui; font-variant-numeric: tabular-nums;
    text-shadow: 0 0 6px #0C0C0C, 0 0 2px #0C0C0C; opacity: 0; transition: opacity 0.15s }
  .past[data-held] b { opacity: 1 }`

/** `past` is the one of `withPast`. The answer removes the bar. */
export function createBar(past) {
  const style = document.createElement('style')
  style.textContent = LOOK
  const bar = document.createElement('div')
  bar.className = 'past'
  bar.setAttribute('aria-label', 'Go back in time')
  bar.innerHTML = '<i></i><i></i>' + SIGN + '<b></b>'
  document.body.append(style, bar)
  const [, line, drop, text] = bar.children
  let finger = null
  let part = 1 // The place of the drop, 0 to 1.

  const show = () => {
    const { width } = bar.getBoundingClientRect()
    line.style.transform = `scaleX(${part})`
    drop.style.translate = text.style.translate = `${part * width}px`
  }
  const move = (e) => {
    if (e.pointerId !== finger) return
    const { left, width } = bar.getBoundingClientRect()
    part = Math.max(0, Math.min(1, (e.clientX - left) / width))
    const ticks = Math.round((past.end() - past.first()) * part)
    past.hold(past.first() + ticks)
    text.textContent = `${((ticks + past.first() - past.end()) / 60).toFixed(1).replace('-', '−')} s`
    show()
  }
  const release = (e) => {
    if (e.pointerId !== finger) return
    finger = null
    delete bar.dataset.held
    past.resume()
    part = 1
    line.style.transition = drop.style.transition = 'transform 0.35s cubic-bezier(.2,.8,.2,1), translate 0.35s cubic-bezier(.2,.8,.2,1), scale 0.15s'
    show()
  }
  bar.addEventListener('pointerdown', (e) => {
    if (finger !== null) return
    finger = e.pointerId
    bar.setPointerCapture(finger)
    bar.dataset.held = ''
    line.style.transition = ''
    drop.style.transition = 'scale 0.15s'
    dispatchEvent(new Event('blur')) // The game must not keep a key or a second finger that is down.
    move(e)
  })
  bar.addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) bar.addEventListener(type, release)
  const fit = () => show()
  addEventListener('resize', fit)
  show()
  return () => { removeEventListener('resize', fit); bar.remove(); style.remove() }
}
