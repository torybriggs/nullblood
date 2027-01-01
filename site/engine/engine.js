// Builds the page from facts.json. Each number and each text is there, so new results need no change here.

/** Makes an element: el('p', { className: 'x' }, child, 'text'). */
const el = (name, props = {}, ...children) => {
  const node = Object.assign(document.createElement(name), props)
  node.append(...children.flat().filter((c) => c != null))
  return node
}
const STATES = { measured: 'measured', provisional: 'provisional', unverified: 'not verified' }

fetch('facts.json').then((r) => r.json()).then(({ date, facts, page }) => {
  const used = new Set()
  /** One number of the page. It is a link to its line in the table of sources. */
  function number(id) {
    const fact = facts[id]
    if (!fact) throw Error(`facts.json has no ${id}`)
    used.add(id)
    const { value, unit, state } = fact
    const text = value.toLocaleString('en', { maximumFractionDigits: 2 })
    return el('a', { className: `n ${state}`, href: `#from-${id}`, title: `${fact.label}. ${STATES[state]}` }, unit === '%' ? `${text}%` : unit ? `${text} ${unit}` : text)
  }
  /** Text with {fact} or [words](address) in it. */
  const words = (text) => text.split(/(\{[\w.]+\}|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    if (i % 2 === 0) return part
    const [, name, href] = part.match(/^\[(.+)\]\((.+)\)$/) ?? []
    return href ? el('a', { href }, name) : number(part.slice(1, -1))
  })
  const para = (text, className = '') => el('p', { className }, words(text))

  function view(item, first) {
    const picture = (side, alt) => el('img', { className: side, src: `pictures/${item.id}-${side}.webp`, alt, loading: first ? 'eager' : 'lazy', decoding: 'async', width: 1280, height: 720, draggable: false })
    if (item.clip) return el('div', { className: 'view' }, clip(item))
    if (item.single) return el('div', { className: 'view' }, picture('on', item.alt))
    const [a, b] = item.sides ?? ['off', 'on']
    const range = el('input', { type: 'range', min: 0, max: 100, value: 50, ariaLabel: `${item.name}: slide to compare ${a} and ${b}` })
    const grip = el('div', { className: 'grip' })
    grip.append(document.querySelector('.logo svg').cloneNode(true))
    const box = el('div', { className: `view pair${first ? ' start' : ''}` },
      picture('on', item.alt), picture('off', ''), el('div', { className: 'cut' }), grip,
      el('span', { className: 'side a' }, a), el('span', { className: 'side b' }, b), range)
    slide(box, range)
    return box
  }

  function figure(item, wide, first) {
    return el('figure', { className: wide ? 'wide' : '' }, view(item, first), el('figcaption', {},
      el('h3', {}, words(item.name)), item.time ? number(item.time) : el('span'),
      para(item.note ? `${item.text} ${item.note}` : item.text),
      item.link ? el('a', { className: 'open', href: `../${item.link}${item.link.includes('?') ? '' : '/'}` }, `Open ${item.linkName}`) : null))
  }

  /** Bars from the fact `id`, or from `id.p50` with a line at `id.p99`. A bar much longer than the others leaves the chart. */
  function chart({ name, unit, bars, note }) {
    const rows = bars.map(([label, id]) => ({ label, main: facts[id] ? id : `${id}.p50`, slow: facts[id] ? null : `${id}.p99` }))
    const value = (id) => id ? facts[id].value : 0
    const least = Math.min(...rows.map((r) => value(r.main)))
    const wide = Math.max(...rows.filter((r) => value(r.main) <= 6 * least).map((r) => Math.max(value(r.main), value(r.slow)))) * 1.04
    return el('div', { className: 'chart' }, el('h3', {}, name), el('ol', {}, rows.map((r) => {
      const over = value(r.main) > wide
      const bar = el('div', { className: 'fill' })
      bar.style.width = `${Math.min(100, value(r.main) / wide * 100)}%`
      const track = el('div', { className: 'track' }, bar)
      if (r.slow && !over) {
        const line = el('div', { className: 'slow' })
        line.style.left = `${value(r.slow) / wide * 100}%`
        track.append(line)
      }
      return el('li', { className: `${r.label.startsWith('Nullblood') ? 'own' : ''}${over ? ' over' : ''}` },
        el('div', {}, el('span', {}, r.label), el('span', {}, number(r.main), r.slow ? ' / ' : null, r.slow ? number(r.slow) : null, over ? ', off the chart' : null)), track)
    })), para(note))
  }

  function run({ name, link, first, done, text }) {
    const at = (fact) => `${facts[fact].value / page.agent.scale * 100}%`
    const line = el('div', { className: 'line' }, el('i'), el('span'), el('span'), el('b', {}, 'picture ', number(first)), el('b', {}, 'complete ', number(done)))
    const [bar, a, b, , end] = line.children
    bar.style.width = b.style.left = at(done)
    a.style.left = at(first)
    end.style.left = `clamp(170px, ${at(done)}, calc(100% - 64px))`
    return el('div', { className: 'run' }, el('h3', {}, name), line, para(text), link ? el('a', { className: 'open', href: `../${link}/` }, `Play ${name}`) : null)
  }

  /** `ground` is the color behind a part: '' is night, and there are 'paper' and 'gold'. */
  const section = (ground, { name, text }, ...rest) => el('section', { className: ground }, el('h2', {}, name), text ? para(text) : null, ...rest)
  const row = (tag, cells) => el('tr', {}, cells.map((c) => el(tag, {}, words(c))))
  const world = (w) => el('div', { className: 'world' }, el('img', { src: `../site/media/${w.id}.webp`, alt: '', loading: 'lazy' }),
    el('h3', {}, w.name), para(w.text), el('a', { className: 'open', href: `../${w.id}/` }, `Play ${w.name}`))
  const { marble, worlds, phone, time, agent, effects, speed, missing } = page
  document.querySelector('h1').textContent = page.title
  document.querySelector('header').append(para(page.lead, 'lead'))
  const main = document.querySelector('main')
  main.prepend( // Before the start block, which is in the HTML.
    el('ul', { className: 'short label paper' }, page.short.map((s) => el('li', {}, el('b', {}, words(s.big)), el('span', {}, s.text)))),
    el('section', { className: 'first' }, para(page.drag, 'drag'), figure(page.hero, true, true)),
  )
  main.append(
    ...marble ? [section('paper', marble, figure(marble.item, true))] : [],
    section('', worlds, figure(worlds.clip, true), el('div', { className: 'worlds' }, worlds.items.map(world))),
    section('gold', phone, el('table', { className: 'same label' }, el('thead', {}, row('th', phone.columns)), el('tbody', {}, phone.rows.map((r) => row('td', r)))), ...phone.after.map((t) => para(t, 'after'))),
    section('', time, el('div', { className: 'pairs' }, time.items.map((i) => figure(i)))),
    Object.assign(section('gold', agent, el('div', { className: 'runs' }, agent.items.map(run)), para(agent.after, 'after'), el('a', { className: 'open', href: '../#skills' }, agent.skills)), { id: 'agents' }),
    section('', effects, ...effects.key.map((text) => para(text, 'key')), figure(effects.all, true),
      ...effects.groups.map((g) => el('div', { className: 'look' }, el('h3', {}, g.name), el('div', {}, g.items.map((i) => figure(i))))), ...effects.after.map((t) => para(t, 'after'))),
    section('paper', speed, ...speed.parts.map((s) => el('div', { className: 'part' }, el('h3', {}, s.name), para(s.text), el('div', { className: 'charts' }, s.charts.map(chart)), para(s.after, 'after')))),
    section('gold', missing, el('ul', { className: 'missing' }, missing.items.map((m) => el('li', {}, words(m))))),
  )
  const sources = el('details', {}, el('summary', {}, 'Where each number comes from'), el('table', { className: 'sources' },
    el('thead', {}, row('th', ['Measurement', 'Value', 'Status', 'Conditions', 'File in the project'])),
    el('tbody', {}, [...used].map((id) => {
      const f = facts[id]
      const line = row('td', [f.label, `${f.value.toLocaleString('en')} ${f.unit}`, STATES[f.state], f.conditions, f.source])
      line.id = `from-${id}`
      return line
    }))))
  main.append(sources)
  document.querySelector('footer p').textContent = `These numbers are from ${date}.`

  // The page is empty when the browser looks for the place of a link. A link to a source opens the table first.
  const show = () => {
    if (!location.hash) return
    if (location.hash.startsWith('#from-')) sources.open = true
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: sources.open ? 'center' : 'start' })
  }
  addEventListener('hashchange', show)
  show()
})

/** A silent clip plays while it is on the screen. A clip with sound waits for a tap. */
function clip({ id, sound }) {
  const video = el('video', { src: `clips/${id}.mp4`, poster: `pictures/${id}.webp`, preload: 'none', playsInline: true, controls: !!sound, muted: !sound, loop: !sound })
  if (sound) return video
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still) video.controls = true
  else new IntersectionObserver(([{ isIntersecting }]) => { isIntersecting ? video.play().catch(() => { video.controls = true }) : video.pause() }, { threshold: 0.4 }).observe(video)
  return video
}

/** A finger that moves to the side moves the line. A finger that moves up or down scrolls the page. */
function slide(box, range) {
  const LEAN = 28.125 // The line leans this far to each side, in percent of the width: `--up` and `--down` in engine.css.
  const set = (percent) => {
    box.classList.remove('start')
    // A picture that is gone loses its name too.
    box.classList.toggle('no-a', percent <= 3 - LEAN)
    box.classList.toggle('no-b', percent >= 97 - LEAN)
    box.style.setProperty('--x', `${percent}%`)
  }
  const follow = (e) => {
    const { left, top, width, height } = box.getBoundingClientRect()
    const lean = LEAN * (1 - 2 * (e.clientY - top) / height) // The line stays below the finger at each height.
    const x = Math.min(100 + LEAN, Math.max(-LEAN, (e.clientX - left) / width * 100 - lean))
    range.value = (x + LEAN) / (100 + 2 * LEAN) * 100
    set(x)
  }
  let from = null, moves = false
  box.addEventListener('pointerdown', (e) => {
    from = e
    moves = e.pointerType === 'mouse'
    if (moves) { box.setPointerCapture(e.pointerId); follow(e) }
  })
  box.addEventListener('pointermove', (e) => {
    if (!from) return
    moves ||= Math.abs(e.clientX - from.clientX) > Math.max(4, Math.abs(e.clientY - from.clientY))
    if (moves) follow(e)
  })
  box.addEventListener('pointerup', (e) => { if (from) follow(e); from = null })
  box.addEventListener('pointercancel', () => { from = null })
  range.addEventListener('input', () => set(range.value / 100 * (100 + 2 * LEAN) - LEAN))
}
