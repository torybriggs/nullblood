// A level with no editor server: a public copy, or our own page without `--edit`. The browser keeps the text between visits.
// A person can take it as a `.blood` file, open one again, and go back to the level of the game. It has the same orders as `file.js`.

const LIMIT = 512 * 1024 // As `tools/lib/levels.mjs`.

/** The text of a level in a `.blood` file, or in a file that has only the text. `undefined`: it has no line of this game. */
export function textOf(content, kinds) {
  const text = content.replace(/\r\n?/g, '\n')
  const inside = /\bstr\s*=\s*r"([^"]*)"\s*$/.exec(text)?.[1] ?? text
  if (inside.length > LIMIT || /["\0-\x08\x0b-\x1f\x7f]/.test(inside)) return
  return inside.split('\n').some((row) => kinds.has(row.trim().split(/\s+/)[0])) ? inside : undefined
}

/** `text` is the level of the game. `storage` can refuse each call, for example in a private window. */
export function createLocal(ed, { name, text }, storage = () => localStorage) {
  const key = `nullblood/${ed.name}.level.${name}`
  const get = (at) => { try { return storage().getItem(at) ?? undefined } catch {} }
  const set = (at, value) => { try { if (value === undefined) storage().removeItem(at); else storage().setItem(at, value); return true } catch { return false } }
  const read = () => { const kept = get(key); return kept === undefined ? undefined : textOf(kept, ed.kinds) }
  let saved = read() ?? text
  let refused // The browser did not take this text. Do not ask again for the same one.

  const file = {
    text: saved,
    path: undefined,
    note: '',
    conflict: false,
    isNew: () => ed.level && ed.level.text() !== saved,
    /** The game made a picture of this text, so the next visit can start with it. */
    store(now) {
      if (now === saved || now === refused) return
      // A text that `read` refuses, such as one that is too long, would be lost at the next visit.
      if ((now === text || textOf(now, ed.kinds) !== undefined) && set(key, now === text ? undefined : now)) { saved = now; refused = undefined; ed.stale = true; return }
      file.note = refused === undefined ? 'This browser won’t save your level. Download it before you leave.' : ''
      refused = now
      ed.touch()
    },
    /** The game stopped at its start with the text that was kept. It goes away, and stays beside for a person who looks for it. */
    drop() {
      const kept = get(key)
      if (kept === undefined || !set(key)) return false
      set(`${key}.refused`, kept) // After the removal: a full storage has place for one of them only.
      return true
    },
    /** Another page of this browser changed the level. */
    check() {
      const now = read()
      if (now === undefined || now === saved || ed.busy() || file.isNew()) return
      saved = now
      ed.level.replace(now)
      ed.touch()
    },
    /** The level of the game again. Undo brings the other one back. */
    reset() { ed.level.replace(text); ed.touch() },
    isChanged: () => ed.level.text() !== text,
  }
  return file
}
