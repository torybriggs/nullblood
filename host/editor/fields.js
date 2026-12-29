// The inputs of the panels. Each one is `{ el, show() }`: `show` reads the value again, for example while a hand moves the thing.
// `start` begins a step of the history and `set` changes the value, many times in one step.
import { h, icon } from './dom.js'
import { short } from './text.js'

/** Binds an input: all changes up to the end of the hand are one step. */
function step(el, level, set) {
  let active = false
  el.addEventListener('input', () => { if (!active) { level.begin(); active = true } set(el.value) })
  el.addEventListener('change', () => { if (!active) { level.begin(); set(el.value) } active = false; level.end() })
}

/** A number that a person types, or pulls to the side at its name. */
export function numberField(ed, { label, read, write, step: by = 0.1, digits = 3, axis, unit }) {
  const input = h('input', { type: 'text', inputMode: 'decimal', 'aria-label': label, autocomplete: 'off', spellcheck: false })
  const show = () => { if (document.activeElement !== input) { const v = read(); input.value = v === null ? '' : short(Number(v.toFixed(digits))); input.placeholder = v === null ? 'mixed' : '' } }
  const commit = (text) => { const v = Number(text.replace(',', '.').replace('−', '-')); if (text.trim() && Number.isFinite(v)) ed.step(() => write(v)) }
  input.addEventListener('change', () => { commit(input.value); input.blur(); show() })
  input.addEventListener('focus', () => input.select())
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur()
    if (e.key === 'Escape') { input.value = short(read() ?? 0); input.blur() }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const v = (read() ?? 0) + (e.key === 'ArrowUp' ? 1 : -1) * by * (e.shiftKey ? 10 : 1)
    ed.step(() => write(v))
    input.value = short(v)
  })
  const name = h('span.name', { title: 'Pull to the left or right' }, label)
  name.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    name.setPointerCapture(e.pointerId)
    const from = read() ?? 0, x = e.clientX
    ed.level.begin()
    const move = (e) => { write(Math.round((from + Math.round((e.clientX - x) / 3) * by) / by) * by); ed.touch(); show() }
    const up = () => { name.removeEventListener('pointermove', move); ed.level.end(); ed.touch() }
    name.addEventListener('pointermove', move)
    name.addEventListener('lostpointercapture', up, { once: true })
  })
  return { el: h(`label.number${axis ? `.${axis}` : ''}`, {}, name, input, unit && h('i', {}, unit)), show }
}

const nice = (range) => 10 ** Math.floor(Math.log10(range / 100 || 0.01))

/** A value of a kind, from its `Field`. `read` gives the value or `null` if the selected things differ. */
export function valueField(ed, field, read, write, more = {}) {
  const { sort, name, lo, hi, start, note } = field
  const label = name.replaceAll('_', ' ')
  const row = (kind, ...children) => h(`div.field.${kind}`, { title: note }, ...children)
  if (sort === 'Number' || sort === 'Count') {
    const by = sort === 'Count' ? 1 : Math.max(0.001, nice(hi - lo))
    const range = h('input', { type: 'range', 'aria-label': label })
    Object.assign(range, { min: lo, max: hi, step: by })
    const number = numberField(ed, { label, read, write: (v) => write(Math.min(hi, Math.max(lo, sort === 'Count' ? Math.round(v) : v))), step: by })
    step(range, ed.level, (v) => { write(Number(v)); ed.touch() })
    range.addEventListener('dblclick', () => ed.step(() => write(start)))
    const el = row('range', h('div', {}, number.el), range)
    const show = () => {
      number.show()
      const v = read() ?? lo
      if (document.activeElement !== range || Number(range.value) !== v) range.value = v
      range.style.setProperty('--fill', `${(v - lo) / (hi - lo) * 100}%`)
      el.classList.toggle('own', Math.abs(v - start) > by / 2)
    }
    return { el, show }
  }
  if (sort === 'Color') {
    const input = h('input', { type: 'color', 'aria-label': label })
    const text = h('code')
    step(input, ed.level, (v) => { write(parseInt(v.slice(1), 16)); ed.touch() })
    return { el: h('label.field.color', { title: note }, h('span.name', {}, label), text, input), show: () => { const v = read(); const c = `#${(v ?? 0).toString(16).padStart(6, '0')}`; if (input.value !== c) input.value = c; text.textContent = v === null ? 'mixed' : c } }
  }
  if (sort === 'Switch') {
    const input = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label, onchange: () => ed.step(() => write(input.checked ? 1 : 0)) })
    return { el: h('label.field.switch', { title: note }, h('span.name', {}, label), input), show: () => { input.checked = read() === 1 } }
  }
  if (sort === 'Choice' && field.words.join('').length < 24) {
    const buttons = field.words.map((w, i) => h('button', { type: 'button', onclick: () => ed.step(() => write(i)) }, w))
    return { el: row('choice', h('span.name', {}, label), h('div.parts', {}, buttons)), show: () => { const v = read(); buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(v === i))) } }
  }
  if (sort === 'Choice' || sort === 'Link') {
    const select = h('select', { 'aria-label': label, onchange: () => { ed.step(() => write(sort === 'Link' ? select.value : Number(select.value))); select.blur() } })
    const show = () => {
      const v = read()
      const list = sort === 'Link' ? [['', 'nothing'], ...more.names().map((n) => [n, n])] : field.words.map((w, i) => [i, w])
      const key = JSON.stringify(list)
      if (select.dataset.key !== key) { select.replaceChildren(...list.map(([value, text]) => h('option', { value }, text))); select.dataset.key = key }
      select.value = v ?? ''
    }
    const aim = sort === 'Link' && h('button.square', { type: 'button', title: 'Click a thing in the picture', onclick: () => more.choose((name) => ed.step(() => write(name))) }, icon('aim'))
    return { el: row('select', h('span.name', {}, label), select, aim), show }
  }
  if (sort === 'Path') return { el: row('path', h('span.name', {}, label), h('p', {}, 'Pull its corners in the picture. A small dot makes a new corner. Double-click takes one away.'), h('button', { type: 'button', onclick: () => ed.step(() => write(more.first())) }, 'New path')), show() {} }
  const input = h('input', { type: 'text', 'aria-label': label, autocomplete: 'off', spellcheck: false, onchange: () => { ed.step(() => write(input.value)); input.blur() } })
  return { el: h('label.field.word', { title: note }, h('span.name', {}, label), input), show: () => { if (document.activeElement !== input) input.value = read() ?? '' } }
}
