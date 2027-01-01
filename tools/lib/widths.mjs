// Finds what goes past the right side of a page. `scrollWidth` alone is not enough: `overflow: hidden` cuts a thing and hides the fault,
// and the window of a phone page grows with a page that is too wide. So each element and each text is compared with the width of the document.

/** A small phone, the sizes of a modern iPhone, a folding phone closed and open, upright and on its side, and the border between the two layouts. */
export const WIDTHS = [[320, 568], [360, 740], [375, 667], [382, 580], [390, 760], [402, 780], [430, 830], [594, 368], [669, 743], [699, 900], [700, 900], [720, 900], [768, 1024], [951, 537], [1440, 900]]

/** Runs in the page. The box of the large drop goes past the side by design, and its header cuts it: nothing else may do this. Gives a text for each fault, and nothing if all is inside. */
export const past = () => {
  const { clientWidth: width, scrollWidth } = document.documentElement, faults = []
  if (scrollWidth > width) faults.push(`the page is ${scrollWidth} px wide`)
  const name = (n) => `${n.localName}${n.id ? `#${n.id}` : ''}${[...n.classList].map((c) => `.${c}`).join('')} in ${n.closest('[id]')?.id ?? 'the page'}`
  const shown = (n) => n.checkVisibility({ visibilityProperty: true }) && !n.closest('#drop, svg svg, svg > *, .said')
  for (const n of document.body.querySelectorAll('*')) {
    const { right, width: w, height: h } = n.getBoundingClientRect()
    if (w && h && right > width + 1 && shown(n)) faults.push(`${name(n)} ends at ${Math.round(right)}`)
  }
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange()
  for (let t; (t = texts.nextNode());) {
    if (!t.data.trim() || !shown(t.parentElement)) continue
    range.selectNodeContents(t)
    const { right, width: w } = range.getBoundingClientRect()
    if (w && right > width + 1) faults.push(`the text "${t.data.trim().slice(0, 30)}" ends at ${Math.round(right)}`)
  }
  return faults
}
