// What is around the picture: the bar with the tools, the list and the kinds on the left, and the values on the right.
// On a narrow screen the two sides are one sheet at the bottom with tabs.
import { h, icon } from './dom.js'
import { numberField, valueField } from './fields.js'
import { bindKeys, KEYS } from './keys.js'
import { SIGN } from '../sign.js'
import { value, word } from './text.js'
import { createTour } from './tour.js'

const TOOLS = [['move', 'Move', 'W'], ['turn', 'Turn', 'E'], ['size', 'Size', 'R']]
const mac = /Mac|iP/.test(navigator.platform)
const say = (keys) => keys.replaceAll('Mod', mac ? '⌘' : 'Ctrl+')

/** `server`: our own server. A public copy has no page of the game with the level of the visitor, so the sign goes to the gallery. */
export function createPanels(ed, root, server) {
  const button = (name, title, onclick, ...more) => h('button.tool', { type: 'button', title, 'aria-label': title, onclick }, icon(name), ...more)

  // The bar.
  const levels = h('select.level', { 'aria-label': 'Level', onchange: async () => {
    if (ed.file.isNew() && !confirmLeave()) { levels.value = ed.which; return }
    await ed.open(Number(levels.value))
    levels.value = ed.which
    levels.blur()
  } }, ed.levels.map((l, i) => h('option', { value: i }, l.name)))
  let leave = '' // The state that a person agreed to drop.
  const confirmLeave = () => { const now = `${ed.which} ${ed.level.version()}`; if (leave === now) return true; leave = now; note('This level has changes that are not saved. Select again to drop them.'); return false }
  const tools = TOOLS.map(([id, label, key]) => button(id, `${label} (${key})`, () => { ed.tool = id; ed.touch() }))
  const snap = button('snap', 'Snap to the grid (X). Hold ' + (mac ? '⌘' : 'Ctrl') + ' for the other way', () => { ed.snap = !ed.snap; ed.touch() })
  const undo = button('undo', `Undo (${say('Mod')}Z)`, ed.undo)
  const redo = button('redo', `Redo (${say('Mod')}⇧Z)`, ed.redo)
  const play = h('button.play', { type: 'button', title: 'Play from the start (P)', onclick: () => ed.play() }, icon('play'), 'Play')
  const here = h('button.here', { type: 'button', title: 'Play from the middle of the picture, or from the selected thing (⇧P)', onclick: () => ed.playHere() }, icon('pin'), h('span', {}, 'From here'))
  const eye = button('eye', 'Look through the camera of the game (C)', ed.look)
  const help = button('help', 'Keys and mouse (?)', () => { keys.hidden = !keys.hidden })
  const save = h('button.save', { type: 'button', onclick: () => ed.save() })
  const bar = h('header.bar', {},
    h('a.home', server ? { href: './', title: 'To the game' } : { href: '../', title: 'All games' }, h('span', { innerHTML: SIGN })),
    levels, h('div.group', { role: 'group', 'aria-label': 'Tools' }, tools), snap, h('div.group.history', {}, undo, redo),
    h('div.middle', {}, play, ed.kinds.has('start') && here), eye, help, save)
  const tune = h('button', { type: 'button', title: 'Change light and feel while you play', onclick: () => { ed.tuning = !ed.tuning; tab = 'world'; ed.touch() } }, icon('sun'), h('span', {}, 'Tune'))
  const game = h('header.bar.game', {}, h('button.play', { type: 'button', title: 'Back to the level (Esc)', onclick: ed.stop }, icon('stop'), 'Edit'), h('button', { type: 'button', title: 'The same run again', 'aria-label': 'Again', onclick: ed.again }, icon('again')), tune)

  // The left side.
  const search = h('input.search', { type: 'search', placeholder: 'Find a thing', 'aria-label': 'Find a thing', autocomplete: 'off', oninput: () => { listKey = ''; ed.touch() }, onkeydown: (e) => {
    // Enter: go to the first thing that was found.
    if (e.key !== 'Enter') return
    drawList() // The text can be newer than the list.
    const first = list.querySelector('[role=option]')
    if (first) { first.click(); ed.frame(); search.blur() }
  } })
  const list = h('div.list', { role: 'listbox', 'aria-label': 'Things in the level', 'aria-multiselectable': 'true' })
  const cards = h('div.cards')
  // With no server: a file in, and the level of the game again. The bar has the file out, but a narrow one has no place for it.
  const file = h('input', { type: 'file', hidden: true, onchange: async () => { const [one] = file.files; if (one) ed.take(await one.text()); file.value = '' } })
  const reset = h('button', { type: 'button', title: 'Go back to the original level. Undo brings yours back', onclick: () => ed.file.reset() }, icon('again'), 'Start over')
  const files = h('div.files', {}, h('button.out', { type: 'button', title: 'Download this level as a file', onclick: () => ed.save() }, icon('down'), 'Download'), h('button', { type: 'button', title: 'Open a level from a file', onclick: () => file.click() }, icon('up'), 'Open'), reset, file)
  const left = h('aside.left', {}, h('section.things', {}, h('h2', {}, 'In the level'), search, list, files), h('section.add', {}, h('h2', {}, 'Add'), cards))

  // The right side.
  const body = h('div.body')
  const tabs = [['list', 'Level', 'list'], ['add', 'Add', 'plus'], ['thing', 'Thing', 'thing'], ['world', 'World', 'sun']].map(([id, label, i]) =>
    h('button', { type: 'button', role: 'tab', value: id, onclick: () => { const same = tab === id && ed.sheet; tab = id; ed.sheet = !same; ed.touch() } }, icon(i), label))
  const right = h('aside.right', {}, h('nav', { role: 'tablist' }, tabs), body)
  const notes = h('div.note', { role: 'status', hidden: true })
  const keys = h('div.keys', { hidden: true, onclick: () => { keys.hidden = true } }, h('div', {}, h('h2', {}, 'Keys and mouse'), h('dl', {}, KEYS.flatMap(([k, text]) => [h('dt', {}, say(k)), h('dd', {}, text)]))))
  root.append(bar, game, left, right, notes, keys)
  createTour(ed, root)
  bindKeys(ed, { search, keys })
  // A key in an input is for the input.
  for (const type of ['keydown', 'keyup']) root.addEventListener(type, (e) => { if (e.target.closest('input, select')) { if (type === 'keydown' && (e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); e.target.blur(); ed.save() } e.stopPropagation() } })

  // What a person did not end: a button that is down, or a text that they type.
  let held = false, typed = null
  root.addEventListener('pointerdown', () => { held = true }, true)
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { held = false }, true)
  addEventListener('pointermove', (e) => { if (!e.buttons) held = false }, true) // A menu of the system can take the end of a click.
  root.addEventListener('input', (e) => { typed = e.target === search ? null : e.target })
  for (const type of ['change', 'focusout']) root.addEventListener(type, () => { typed = null })

  let tab = 'thing'
  let noteTimer
  function note(text, ...actions) {
    clearTimeout(noteTimer)
    notes.hidden = !text
    notes.replaceChildren(h('p', {}, text ?? ''), ...actions)
    if (text && !actions.length) noteTimer = setTimeout(() => { notes.hidden = true }, 6000)
  }

  // The kinds as cards. A click takes one, then a click in the picture puts it down. Or pull it into the picture.
  // The pictures arrive one after the other: a letter waits in the place. Nothing else changes then, so a click or a number in work is safe.
  const picture = (kind) => { const src = ed.pictures.get(kind); return src ? h('img', { src, alt: '', draggable: false }) : h('b', { 'data-kind': kind }, kind[0].toUpperCase()) }
  const drawPictures = () => { for (const b of root.querySelectorAll('b[data-kind]')) if (ed.pictures.has(b.dataset.kind)) b.replaceWith(picture(b.dataset.kind)) }
  function drawCards() {
    if (cards.childElementCount) { for (const c of cards.children) c.setAttribute('aria-pressed', String(ed.placing?.kind === c.value)); return }
    cards.replaceChildren(...[...ed.kinds.values()].filter((k) => !k.one).map((k) => {
      const card = h('button.card', { type: 'button', value: k.name, title: k.note, 'aria-pressed': 'false' }, picture(k.name), h('span', {}, k.name))
      card.addEventListener('pointerdown', (e) => {
        if (e.button) return
        const from = [e.clientX, e.clientY]
        const touch = e.pointerType !== 'mouse'
        let pulled = false
        const place = (e) => { const r = ed.view.el.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; return document.elementsFromPoint(e.clientX, e.clientY).includes(ed.view.el) ? [x, y] : null }
        const move = (e) => {
          if (!pulled && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8 && !touch) { pulled = true; ed.view.place(k.name) }
          const p = pulled && ed.placing && place(e)
          if (p) ed.view.follow(...p, e)
        }
        const up = (e) => {
          for (const [type, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(type, f)
          if (e.type === 'pointercancel' || pulled && !ed.placing) return ed.view.stop()
          if (!pulled) { if (touch) { ed.view.placeHere(k.name); tab = 'thing'; ed.sheet = false } else if (ed.placing?.kind === k.name) ed.view.stop(); else ed.view.place(k.name) } else if (place(e)) ed.view.put(e.shiftKey); else ed.view.stop()
          ed.touch()
        }
        addEventListener('pointermove', move)
        for (const type of ['pointerup', 'pointercancel']) addEventListener(type, up)
      })
      return card
    }))
  }

  // The list. A comment on its own line is a heading.
  let listKey, anchor
  function drawList() {
    const rows = ed.level.rows(), picked = ed.level.picked(), want = search.value.trim().toLowerCase()
    const key = JSON.stringify([rows.map((r) => [r.id, r.thing ? r.thing.kind + r.thing.name + (ed.view.busy() ? '' : r.thing.at) : r.raw]), picked, ed.faults, want])
    if (key === listKey) return
    listKey = key
    const faults = new Map(ed.faults.map((f) => [f.line, f.text]))
    const shown = []
    let head = null
    rows.forEach((r, i) => {
      const raw = r.raw.trim(), fault = faults.get(i + 1)
      if (raw.startsWith('//')) { head = h('h3', {}, raw.replace(/^\/+\s*/, '')); return }
      if (!raw || r.thing && ed.kinds.get(r.thing.kind).one && !fault) return
      if (want && !raw.toLowerCase().includes(want)) return
      if (head) { shown.push(head); head = null }
      if (fault || !r.thing) { shown.push(h('div.row.fault', { title: raw }, icon('warn'), h('span', {}, `Line ${i + 1}: ${fault ?? raw}`))); if (!r.thing || ed.kinds.get(r.thing.kind).one) return }
      const { kind, name } = r.thing
      shown.push(h('button.row', {
        type: 'button', role: 'option', 'aria-selected': String(picked.includes(r.id)), title: ed.kinds.get(kind).note, ondblclick: () => ed.frame([r.id]),
        onpointerenter: () => ed.view.hover(r.id), onpointerleave: () => ed.view.hover(null),
        onclick: (e) => {
          const things = ed.level.things().map((t) => t.id)
          if (e.shiftKey && anchor) { const [a, b] = [things.indexOf(anchor), things.indexOf(r.id)].sort((x, y) => x - y); ed.pick(things.slice(a, b + 1)) } else if (e.metaKey || e.ctrlKey) ed.pick(picked.includes(r.id) ? picked.filter((o) => o !== r.id) : [...picked, r.id])
          else { ed.pick([r.id]); tab = tab === 'world' ? 'thing' : tab }
          anchor = r.id
        },
      }, picture(kind), h('span', {}, name || kind), h('small', {}, name ? kind : r.thing.at.filter((_, i) => i !== (ed.flat ? 2 : 1)).map((v) => Math.round(v * 10) / 10).join(', '))))
    })
    if (!shown.length) shown.push(h('p.empty', {}, want ? 'No thing has this name.' : 'This level is empty. Take a thing from “Add” and click in the picture.'))
    list.replaceChildren(...shown)
    list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }

  // The values. The panel is new only for another selection: during a move the inputs read their values again.
  let bodyKey, fields = []
  function drawThing() {
    const ids = ed.level.picked(), things = ids.map(ed.level.get)
    const add = (f) => { fields.push(f); return f.el }
    if (!things.length) {
      return [h('div.nothing', {}, icon('thing'), h('h2', {}, 'Nothing is selected'), h('p', {}, 'Click a thing in the picture to change it. Or take a new one from “Add”.'))]
    }
    const now = () => ids.map(ed.level.get).filter(Boolean)
    const same = (list) => (list.every((v) => v === list[0]) ? list[0] : null)
    const each = (change) => { for (const t of now()) ed.level.set(t.id, change(t)) }
    const one = things.length === 1 && things[0]
    const kinds = new Set(things.map((t) => t.kind)), kind = kinds.size === 1 && ed.kinds.get(things[0].kind)
    const part = (key, i, label, more = {}) => add(numberField(ed, {
      label, axis: 'xyz'[i], read: () => same(now().map((t) => t[key][i])), step: key === 'turn' ? 5 : key === 'scale' ? 0.1 : 0.25,
      digits: 2, write: (v) => each((t) => ({ [key]: t[key].map((o, n) => (n === i ? v : o)), ...(key === 'at' && i === 1 && !ed.flat ? { land: false } : {}) })), ...more,
    }))
    const row = (label, ...inputs) => h('div.place', {}, h('span', {}, label), h('div', {}, inputs))
    const axes = ed.flat ? [0, 1] : [0, 1, 2]
    const title = one ? h('input.title', { type: 'text', value: one.name, placeholder: one.kind, 'aria-label': 'Name', autocomplete: 'off', spellcheck: false, title: 'A name, so that another thing can find it' }) : h('h2', {}, `${things.length} things`)
    if (one) {
      title.addEventListener('change', () => {
        const name = title.value.trim().replace(/[\s"]+/g, '_')
        const taken = ed.kinds.get(one.kind).fields.some((f) => f.name === name) || ['at', 'turn', 'scale'].includes(name) || /^\/\//.test(name)
        if (taken) note(`“${name}” is the name of a value. Use a different one.`)
        else ed.step(() => ed.level.set(one.id, { name: name && name !== now()[0].name ? ed.level.freeName(name) : name }))
        title.blur()
      })
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter') title.blur() })
      fields.push({ show: () => { if (document.activeElement !== title) title.value = now()[0]?.name ?? '' } })
    }
    const names = () => ed.level.things().filter((t) => t.name && !ids.includes(t.id)).map((t) => t.name)
    const choose = (take) => {
      ed.choosing = (id) => {
        const t = ed.level.get(id)
        // A thing needs a name before another one can point at it.
        if (!t.name) ed.step(() => { const name = ed.level.freeName(t.kind); ed.level.set(id, { name }); take(name) })
        else take(t.name)
      }
      note('Click the thing in the picture. Esc stops.')
      ed.touch()
    }
    return [
      h('div.head', {}, kind && picture(kind.name), h('div', {}, title, h('small', {}, one ? kind.note || kind.name : kind ? kind.name : [...kinds].join(', ')))),
      h('section', {},
        row('Place', ...axes.map((i) => part('at', i, 'xyz'[i]))),
        ed.hilly && one ? add(valueField(ed, { sort: 'Switch', name: 'on the land', note: 'Its height follows the land' }, () => (now()[0]?.land ? 1 : 0), (v) => each(() => ({ land: v === 1 })))) : null,
        row('Turn', ...(ed.flat ? [part('turn', 2, '°')] : axes.map((i) => part('turn', i, 'xyz'[i])))),
        row('Scale', ...axes.map((i) => part('scale', i, 'xyz'[i])))),
      kind && kind.fields.length ? h('section', {}, kind.fields.map((f) => add(valueField(ed, f, () => same(now().map((t) => (f.sort === 'Path' ? '' : value(t, f)))),
        (v) => each(() => ({ values: { [f.name]: word(f, v) } })), { names, choose, first: () => (f.words.length ? value({ values: {} }, f) : [[0, 0], [kind.width * 2 || 2, 0]]) })))) : null,
      h('section.acts', {},
        h('button', { type: 'button', title: `Copy (${say('Mod')}D)`, onclick: ed.copy }, icon('copy'), 'Copy'),
        h('button', { type: 'button', title: 'Put it on what is below (G)', onclick: ed.drop }, icon('down'), 'To ground'),
        h('button', { type: 'button', title: 'Show it (F)', onclick: () => ed.frame() }, icon('aim'), 'Show'),
        h('button.danger', { type: 'button', title: 'Delete (⌫)', onclick: ed.remove }, icon('bin'), 'Delete')),
    ]
  }
  function drawWorld() {
    const settings = [...ed.kinds.values()].filter((k) => k.one), few = settings.length < 3
    if (!settings.length) return [h('div.nothing', {}, icon('sun'), h('h2', {}, 'No settings'), h('p', {}, 'This game has no light or feel in its levels.'))]
    return settings.map((k) => {
      const parts = k.fields.map((f) => { const it = valueField(ed, f, () => value(ed.level.one(k.name), f), (v) => ed.level.setOne(k.name, { [f.name]: word(f, v) }), {}); fields.push(it); return it.el })
      const key = `nullblood.edit.${k.name}`
      const el = h('details', { open: (sessionStorage[key] ?? (['sun', 'feel'].includes(k.name) || few ? '1' : '')) === '1', ontoggle: () => { sessionStorage[key] = el.open ? '1' : '' } }, h('summary', {}, k.name, h('small', {}, k.note)), parts)
      return el
    })
  }

  function drawFile() {
    const fresh = ed.file.isNew(), disk = !!ed.file.path
    save.disabled = !fresh && disk
    save.textContent = disk ? (fresh ? 'Save' : 'Saved') : 'Download'
    save.title = disk ? `${ed.file.path} (${say('Mod')}S)` : `${fresh ? '' : 'Your level is saved in this browser. '}Download a copy (${say('Mod')}S)`
    save.classList.toggle('new', fresh)
    save.classList.toggle('local', !disk)
    files.hidden = disk
    if (!disk) reset.disabled = !ed.file.isChanged()
    if (ed.file.conflict) {
      note(ed.file.note, h('button', { type: 'button', onclick: () => { note(); ed.file.take() } }, 'Take the file'), h('button', { type: 'button', onclick: () => { note(); ed.file.keep() } }, 'Keep mine'))
    } else if (ed.file.note) { note(ed.file.note); ed.file.note = '' }
  }
  ed.note = note

  return {
    busy: () => held || !!typed?.isConnected,
    draw() {
      const play = ed.mode === 'play'
      levels.value = ed.which
      tools.forEach((b, i) => b.setAttribute('aria-pressed', String(ed.tool === TOOLS[i][0])))
      snap.setAttribute('aria-pressed', String(ed.snap))
      eye.setAttribute('aria-pressed', String(ed.gameCamera))
      tune.setAttribute('aria-pressed', String(!!ed.tuning))
      undo.disabled = !ed.level.canUndo()
      redo.disabled = !ed.level.canRedo()
      root.dataset.tab = tab
      root.toggleAttribute('data-sheet', !!ed.sheet)
      root.toggleAttribute('data-tuning', play && !!ed.tuning)
      tabs.forEach((b) => b.setAttribute('aria-selected', String(b.value === tab)))
      drawFile()
      drawCards()
      drawList()
      const wide = tab === 'world' ? 'world' : 'thing'
      const ids = ed.level.picked()
      const key = wide === 'world' ? `world ${ed.which}` : JSON.stringify([ed.which, ids, ids.map((id) => ed.level.get(id).kind)])
      if (key !== bodyKey) { bodyKey = key; fields = []; body.replaceChildren(...(wide === 'world' ? drawWorld() : drawThing()).filter(Boolean)); body.scrollTop = 0 }
      for (const f of fields) f.show()
      drawPictures()
    },
  }
}
