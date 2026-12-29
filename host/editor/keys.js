// The keys of the editor. They are the ones that other editors have.
import { add, AXES, mul } from './space.js'

export const KEYS = [
  ['Click', 'Select. Click again for the thing behind it'], ['⇧ Click', 'Select more. ⇧ and pull: a frame'],
  ['Pull a selected thing', 'Move it (in 2D: each thing). Alt: move a copy'], ['Pull the background', 'Look around'], ['Right button', 'Turn the head, with W A S D and Q E to fly'],
  ['Wheel, pinch', 'Near and far'], ['Middle button, Space', 'Move the picture'],
  ['W  E  R', 'Move, turn, size'], ['X', 'Snap on and off'], ['Arrows', 'One small step. ⇧: a large one'], ['G', 'Put it on the ground'], ['F', 'Show the thing, or all'],
  ['ModD  ⌫', 'Copy, delete'], ['ModC  ModV', 'The lines as text, also to another level'], ['ModZ  ⇧ModZ', 'Undo, redo'],
  ['P  ⇧P', 'Play, play from here'], ['Esc', 'Back to the level'], ['C', 'The camera of the game'], ['/', 'Find. Enter: go to it'], ['ModS', 'Save'],
]

/** A listener for each key. It runs before the ones of the game, and during the edit mode the game gets no key. */
export function bindKeys(ed, { search, keys }) {
  const nudge = (e) => {
    const { yaw } = ed.camera
    const quarter = Math.round(yaw / (Math.PI / 2)) * Math.PI / 2
    const right = [Math.round(Math.cos(quarter)), 0, Math.round(-Math.sin(quarter))], ahead = [Math.round(-Math.sin(quarter)), 0, Math.round(-Math.cos(quarter))]
    const up = ed.flat || e.altKey ? AXES[1] : ahead
    const way = { ArrowRight: right, ArrowLeft: mul(right, -1), ArrowUp: up, ArrowDown: mul(up, -1) }[e.code]
    const by = mul(way, (ed.snap ? 0.25 : 0.05) * (e.shiftKey ? 4 : 1))
    ed.step(() => { for (const id of ed.level.picked()) { const t = ed.level.get(id); ed.level.set(id, { at: add(t.at, by), ...(up === AXES[1] && !ed.flat && by[1] ? { land: false } : {}) }) } })
  }
  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => '')
    const rows = ed.level.read(text)
    if (!rows.length) return ed.note('The clipboard has no lines of a level.')
    ed.step(() => { ed.level.pick(ed.level.paste(rows)) })
  }
  const act = {
    KeyW: () => { ed.tool = 'move' }, KeyE: () => { ed.tool = 'turn' }, KeyR: () => { ed.tool = 'size' }, KeyX: () => { ed.snap = !ed.snap },
    KeyG: ed.drop, KeyF: () => ed.frame(), KeyC: ed.look, Delete: ed.remove, Backspace: ed.remove, Slash: () => search.focus(),
    KeyP: (e) => (e.shiftKey ? ed.playHere() : ed.play()),
    Escape: () => { if (!keys.hidden) keys.hidden = true; else if (ed.view.busy() || ed.choosing) ed.view.stop(); else if (ed.gameCamera) ed.look(); else ed.pick([]) },
    ArrowUp: nudge, ArrowDown: nudge, ArrowLeft: nudge, ArrowRight: nudge,
  }
  const mod = {
    KeyZ: (e) => (e.shiftKey ? ed.redo() : ed.undo()), KeyY: ed.redo, KeyD: ed.copy, KeyS: ed.save, KeyV: paste,
    KeyA: () => ed.pick(ed.level.things().map((t) => t.id)),
    KeyC: () => navigator.clipboard.writeText(ed.level.picked().map((id) => ed.level.rows().find((r) => r.id === id).raw).join('\n')).catch(() => {}),
  }
  addEventListener('keydown', (e) => {
    if (ed.mode === 'play') { if (e.code === 'Escape') { e.stopImmediatePropagation(); ed.stop() } return }
    e.stopImmediatePropagation()
    ed.view.keys.add(e.code)
    if (e.code === 'Space') e.preventDefault()
    const run = e.metaKey || e.ctrlKey ? mod[e.code] : e.key === '?' ? () => { keys.hidden = !keys.hidden } : ed.view.looks() ? undefined : act[e.code]
    if (!run) return
    if (e.repeat && !e.code.startsWith('Arrow') && e.code !== 'KeyZ') return
    e.preventDefault()
    run(e)
    ed.touch()
  })
  addEventListener('keyup', (e) => { ed.view.keys.delete(e.code); if (ed.mode === 'edit') e.stopImmediatePropagation() })
  addEventListener('blur', () => ed.view.keys.clear())
  addEventListener('focus', () => ed.file.check())
  addEventListener('storage', () => ed.file.check()) // Another page of this browser: only `local.js` keeps a level there.
}
