// The level editor: `?edit` on the page of a game with levels (`engine/level/`), or `?edit=<level>`.
// The game draws the picture. The editor is a layer over it: it changes the text of the level, and the game reads that text again.
// `text.js` is the text and its history, `space.js` the math, `view.js` the hands in the picture, `panels.js` what is around it.
import { createFile } from './file.js'
import { createLocal, textOf } from './local.js'
import { createPanels } from './panels.js'
import { takePicture } from './pictures.js'
import { add, boxAround, boxOf, corners, createCamera, floor, ground } from './space.js'
import { createLevel, readKinds } from './text.js'
import { createView } from './view.js'

const AFTER = 48 // Pictures after a change. The image gets its clean edges from more than one picture.
const query = new URLSearchParams(location.search)

/** `game` is the one of `loadGame`. The answer has the game that the page uses in its place. `server`: this is our own server, not a public copy. */
export async function createEditor(game, { canvas, fail, server }) {
  const name = location.pathname.split('/').at(-2)
  let origin = [0, 0, 0] // Where the zero of the level stands in the world. The page counts from the zero of the level.
  let open = false
  const heights = (list) => {
    if (!open) return list.map(() => 0) // The land is in the game, and there is no game yet.
    const given = game.lent('nullblood_level_ground', list.flatMap(([x, z]) => [origin[0] + x, origin[2] + z]))
    return list.map((_, i) => given[i * 2 + 1] - origin[1])
  }
  const { kinds, levels } = readKinds(JSON.parse(game.told('nullblood_level_kinds', '')), (x, z) => heights([[x, z]])[0])
  if (!levels.length) throw Error('The game names no level: use `k.level("yard", YARD)` in `Stage.kinds`.')

  const ed = {
    name, kinds, levels, heights, flat: kinds.flat, camera: createCamera(kinds.flat),
    /** The land is not one flat plane, so a thing can stand on it with two numbers. */
    hilly: false,
    level: undefined, file: undefined, which: 0,
    mode: 'edit', tool: 'move', snap: true, gameCamera: false,
    placing: null, // `{ kind, id }`: a new thing that is below the pointer.
    choosing: null, // A function that takes the next thing that a person clicks: the target of a link.
    faults: [], pictures: new Map(),
  }

  let seed = 1
  let ready = false // All parts of the picture are there.
  let frames = AFTER // How many pictures the game still draws.
  let loaded, settled // The text that the game has, and the same text with no settings.
  let rest = 0 // No new load before this time: a large level does not stop the hand.
  let eye = ''
  let from // The text of a run from another start.
  let last = 0

  /** Something is different: the panels and the lines over the picture follow in the next frame. */
  ed.touch = () => { ed.stale = true; frames = AFTER }

  const things = (text) => text.split('\n').filter((row) => !kinds.get(row.trim().split(/\s+/)[0])?.one).join('\n')
  /** The game starts in this text. */
  ed.load = (text) => {
    const answer = JSON.parse(game.told('nullblood_level_load', text, seed, ed.which))
    if (answer.origin.join() !== origin.join()) { origin = answer.origin; ed.level.settle() }
    return answer.faults
  }
  /** The camera of the game looks from here. Nothing: its own place again. */
  ed.show = (camera) => game.lent('nullblood_level_eye', camera ? [...add(camera.eye(), origin), ...add(camera.target, origin), camera.fov] : [])
  const send = (text) => { ed.faults = ed.load(text); loaded = text; settled = things(text); eye = ''; ed.stale = true }
  /** Only the settings are new. `false`: the game must start again for them. */
  const adjust = (text) => {
    const { faults, taken } = JSON.parse(game.told('nullblood_level_adjust', text))
    if (taken || ed.mode === 'play') { ed.faults = faults; loaded = text; ed.stale = true }
    return taken
  }
  const look = (force) => {
    const c = ed.camera
    const own = ed.mode === 'play' || ed.gameCamera
    const next = own ? 'own' : [...c.eye(), ...c.target, c.fov].join()
    if (!force && next === eye) return
    if (force) ed.show()
    ed.show(own ? undefined : c)
    eye = next
    frames = AFTER
  }

  /** One frame of the edit mode. */
  function still() {
    const now = performance.now()
    view.fly(Math.min(0.05, (now - last) / 1000))
    last = now
    const text = ed.level.text()
    if (text !== loaded && now >= rest) {
      if (things(text) !== settled || !adjust(text)) {
        send(text)
        const cost = performance.now() - now
        rest = cost > 8 ? performance.now() + cost * 2 : 0
      }
      frames = AFTER
    }
    look()
    if (ed.stale) { ed.stale = false; panels.draw(); view.draw() }
    if (frames > 0) { frames--; game.draw(0) }
    if (text === loaded && !ed.busy()) ed.file.store?.(text)
    if (ready && text === loaded && frames < AFTER - 4) picture()
  }

  /** A quiet frame makes the picture of one kind. */
  function picture() {
    const kind = [...kinds.values()].find((k) => !k.one && !ed.pictures.has(k.name))
    if (!kind || ed.mode !== 'edit' || view.busy()) return
    ed.pictures.set(kind.name, takePicture(ed, game, canvas, kind))
    send(ed.level.text())
    look(true)
    ed.touch()
  }

  const wrapped = {
    __proto__: game,
    open(...values) {
      seed = values[0]
      game.open(...values)
      const first = !open
      if (first) {
        open = true
        ed.hilly = !ed.flat && heights(Array.from({ length: 64 }, (_, i) => [(i % 8) * 23 - 80, (i >> 3) * 31 - 100])).some((y) => y !== 0)
        ed.level.settle()
        ed.frame([])
      }
      try { send(ed.mode === 'play' && from ? from : ed.level.text()) } catch (e) {
        if (first && ed.file.drop?.()) location.reload() // The level that the browser kept: start with the one of the game.
        throw e
      }
      look(true)
    },
    resize(screen) { game.resize(screen); ed.touch() },
    frame(seconds) {
      if (ed.mode === 'edit') return still()
      if (ed.stale) { ed.stale = false; panels.draw() }
      const text = ed.level.text()
      if (text !== loaded) adjust(text) // A slider during play.
      game.frame(seconds)
      if (!ed.busy()) ed.file.store?.(text)
    },
  }

  // The orders. The keys, the panels and a script use the same ones.

  /** `at`: a new place for the start of the level. */
  ed.play = (at) => {
    if (ed.mode === 'play') return
    view.stop()
    from = undefined
    const start = at && ed.level.things().find((t) => t.kind === 'start')
    if (start) {
      const other = createLevel(ed.level.text(), kinds)
      other.set(other.things().find((t) => t.kind === 'start').id, { at, land: false })
      from = other.text()
    }
    ed.mode = 'play'
    document.body.dataset.edit = 'play'
    ed.told?.('play')
    document.activeElement?.blur()
    send(from ?? ed.level.text())
    loaded = ed.level.text()
    look(true)
    if (!matchMedia('(pointer: coarse)').matches) ed.note('You play. Esc goes back to the level.')
    ed.touch()
  }
  /** From the selected thing, or from what is in the middle of the picture. */
  ed.playHere = () => {
    const t = ed.level.get(ed.level.picked()[0])
    const c = ed.camera, starts = ed.level.things().filter((o) => o.kind === 'start').map((o) => o.id) // They are not there in play.
    ed.play(t ? view.beside(t, starts) : view.surface(c.width / 2, c.height / 2, starts, false).at)
  }
  ed.stop = () => {
    if (ed.mode === 'edit') return
    ed.mode = 'edit'
    document.body.dataset.edit = 'edit'
    ed.note(null)
    from = undefined
    dispatchEvent(new Event('blur')) // The game lets all keys go.
    send(ed.level.text())
    look(true)
    ed.touch()
  }
  ed.again = () => { send(from ?? ed.level.text()); loaded = ed.level.text() }
  ed.look = () => { ed.gameCamera = !ed.gameCamera; look(true); ed.touch() }

  /** One step of the history. */
  ed.step = (change) => { view.stop(); ed.level.begin(); change(); ed.level.end(); ed.touch() }
  ed.pick = (ids) => { ed.level.pick(ids); ed.touch() }
  ed.undo = () => { if (view.busy()) view.stop(); else ed.level.undo(); ed.touch() } // Undo in the middle of a move takes the move back.
  ed.redo = () => { view.stop(); ed.level.redo(); ed.touch() }
  ed.remove = () => ed.step(() => ed.level.remove(ed.level.picked()))
  ed.copy = () => ed.step(() => {
    const ids = ed.level.copy(ed.level.picked())
    const by = ed.snap ? 0.5 : 0.3
    for (const id of ids) { const t = ed.level.get(id); ed.level.set(id, { at: add(t.at, ed.flat ? [by, -by, 0] : [by, 0, by]) }) }
    ed.level.pick(ids)
  })
  /** In 2D a path with three corners or more is the thing itself: a rock. */
  ed.outline = (thing) => (ed.flat ? view.pathOf(thing).find((p) => p.length > 2) : undefined)
  ed.box = (thing) => {
    const line = ed.outline(thing)
    return { id: thing.id, ...(line ? boxAround(line) : boxOf(thing, kinds.get(thing.kind), ed.flat)) }
  }
  /** All corners of the box and of the paths. */
  ed.points = (thing) => [...corners(ed.box(thing)), ...view.pathOf(thing).flat()]
  ed.boxes = (skip = []) => ed.level.things().filter((t) => !skip.includes(t.id)).map(ed.box)
  /** The middle of all things, on whole numbers. */
  ed.middle = () => {
    const all = ed.level.things().flatMap(ed.points)
    return [0, 1, 2].map((i) => (all.length ? Math.round((Math.min(...all.map((p) => p[i])) + Math.max(...all.map((p) => p[i]))) / 2) : 0))
  }
  /** Puts the selected things on what is below them. */
  ed.drop = () => ed.step(() => {
    const picked = ed.level.picked()
    const others = ed.level.things().filter((t) => !picked.includes(t.id))
    const outlines = others.map(ed.outline).filter(Boolean), boxes = others.filter((t) => !ed.outline(t)).map(ed.box)
    for (const id of picked) {
      const t = ed.level.get(id), box = ed.box(t)
      const land = kinds.ground(t.at[0], t.at[2])
      if (ed.flat) {
        const top = floor(outlines, add(box.middle, [0, 0.01, 0]))
        if (top !== null) ed.level.set(id, { at: [t.at[0], t.at[1] + top - (box.middle[1] - box.half[1]), 0] })
        else ed.note('There is no ground below.')
        continue
      }
      const top = ground(boxes, add(box.middle, [0, 0.01, 0])) ?? -Infinity
      const kind = kinds.get(t.kind), low = top === -Infinity || ed.hilly && land >= top ? land : top
      if (ed.hilly && low === land && !kind.middle) ed.level.set(id, { land: true })
      else ed.level.set(id, { at: [t.at[0], low + (kind.middle ? t.at[1] - Math.min(...corners(box).map((p) => p[1])) : 0), t.at[2]], land: false })
    }
  })
  /** Shows the selected things, or all of them. */
  ed.frame = (ids = ed.level.picked()) => {
    view.measure()
    const list = ids.length ? ids.map(ed.level.get) : ed.level.things()
    const points = list.flatMap(ed.points)
    if (points.length) ed.camera.frame(points, ids.length ? 0.4 : 0.86)
    ed.touch()
  }
  /** All of the Blood file, as it is in the repository. */
  ed.blood = () => `namespace ${name}\n\npub const ${levels[ed.which].name.toUpperCase()}: str = r"${ed.level.text()}"\n`
  /** With no server: the file goes to the downloads. */
  ed.save = async () => {
    if (ed.file.path) return ed.file.save()
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([ed.blood()])), download: `${levels[ed.which].name}.blood` })
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    ed.note(server ? `Put this file in games/${name}/levels/ of the repository.` : 'Your level is in your downloads. Use “Open” to load it again.')
  }
  /** Takes the text of a level file in the place of this level. Undo brings this one back. */
  ed.take = (content) => {
    const text = textOf(content, kinds)
    const [fault] = text === undefined ? [] : JSON.parse(game.told('nullblood_level_check', text))
    if (text === undefined || fault) { ed.note(fault ? `There’s a mistake on line ${fault.line} of that file: ${fault.text}` : 'That file has no level for this game.'); return false }
    view.stop()
    ed.level.replace(text)
    ed.frame([])
    return true
  }
  let opening = 0
  ed.open = async (which) => {
    const turn = ++opening, version = ed.level?.version()
    const file = server && await createFile(ed, levels[which]) || createLocal(ed, levels[which])
    if (turn !== opening) return // A person already wants another one.
    if (ed.level && ed.level.version() !== version) return ed.note('You changed this level, so it stays open.')
    if (ed.level) view.stop()
    ed.which = which
    ed.file = file
    ed.level = createLevel(ed.file.text, kinds)
    history.replaceState(null, '', `?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), edit: levels[which].name })}`)
    if (open) { send(ed.level.text()); look(true) }
    ed.frame([])
  }

  const link = document.createElement('link')
  Object.assign(link, { rel: 'stylesheet', href: new URL('editor.css', import.meta.url).href })
  const styled = new Promise((resolve) => { link.onload = link.onerror = resolve })
  document.head.append(link)
  await styled
  const root = document.createElement('div')
  root.className = 'editor'
  document.body.append(root)
  document.body.dataset.edit = 'edit'
  const view = ed.view = createView(ed, root)
  const panels = createPanels(ed, root, server)
  ed.busy = () => view.busy() || panels.busy()
  addEventListener('beforeunload', (e) => { if (ed.file.isNew()) e.preventDefault() })
  addEventListener('error', (e) => fail(e.message))
  await ed.open(Math.max(0, levels.findIndex((l) => l.name === query.get('edit'))))
  if (server && query.has('live')) follow(ed)
  ed.game = wrapped
  ed.ready = () => { ready = true; ed.touch() }
  return ed
}

/** `?edit&live` with `tools/serve --edit --live`: a level file that another person or an agent writes is here at once. */
function follow(ed) {
  let known // The build of this page.
  new EventSource(`/live?game=${ed.name}`).onmessage = ({ data }) => {
    const { kind, name, id, code, text } = JSON.parse(data)
    if (kind === 'level' && name === ed.levels[ed.which].name) ed.file.check()
    if (kind === 'error') ed.note(text)
    if (kind !== 'build') return
    if (code === undefined) { known ??= id; return } // The page connects, maybe again: the build that follows tells more.
    if (code && known && known !== id) ed.note('The game has new code.', Object.assign(document.createElement('button'), { type: 'button', textContent: 'Open it', onclick: () => location.reload() }))
    known = id
  }
}
