// What a game keeps on this device between visits: lines of `name=number` (`engine/core/save.blood`). The page keeps them as
// one text and reads two of them. `skills/nullblood/references/save.md` has the contract, which the native host obeys too.
// A private window can refuse the storage. Then the game starts new at each visit, and nothing else changes.

/** The value of a line. As in the engine, a line without its end does not count. */
const field = (text, name) => text.slice(0, text.lastIndexOf('\n') + 1).split('\n').find((row) => row.startsWith(`${name}=`))?.slice(name.length + 1)

/**
 * `calm` and `language`: what the device asks for. They count until the save has its own line.
 * `onFull(letters)`: this device has no room for the save. It comes one time, and again only after a write that worked.
 * A private window that takes nothing from the start is no news.
 */
export function createSave(game, { calm = false, language = '', onFull = () => {}, storage = () => localStorage, session = () => sessionStorage } = {}) {
  const key = `nullblood/${game}`, trial = `${key}.trial`
  const opens = () => { try { storage().getItem(key); return true } catch { return false } } // Some browsers permit no storage at all.
  const get = (from, at) => { try { return from().getItem(at) ?? '' } catch { return '' } }
  const set = (to, at, text) => { try { to().setItem(at, text); return true } catch { return false } }
  const lines = (text) => text.startsWith('{') ? fromJson(text) : text
  let given = '', tries = false // The save of this start. `tries`: the last start with this same text failed, so this one goes without it.
  let last = -Infinity, waiting = '', wrote = false, old = false, refused = false
  return {
    /** The text for the start of the game. */
    read() {
      given = get(storage, key)
      tries = given !== '' && given === get(session, trial)
      const text = tries ? '' : lines(given)
      const first = (name, value) => value && field(text, name) === undefined ? `${name}=${value}\n` : ''
      return first('settings.calm', calm ? 1 : 0) + first('settings.language', short(language)) + text
    },
    /** The picture quality that the player selected: 1 is low, 4 is ultra. 0 is no choice. */
    quality() { const n = Number(field(lines(get(storage, key)), 'settings.quality')); return n >= 0 && n <= 4 ? Math.floor(n) : 0 },
    /**
     * Writes a new text of the game, at most 4 times a second. The answer is true if there was one since the last call.
     * After a refused write it asks one time in 5 s only: a full text is work, and the next one is refused too.
     */
    poll(game, now) {
      if (now - last < (refused ? 5000 : 250)) return false
      if (this.flush(game) || refused) last = now
      const answer = wrote
      wrote = false
      return answer
    },
    /** The same now, because the page can end. A text that the device refuses waits for the next call. */
    flush(game) {
      if (old) return false
      waiting = game.keep() || waiting
      if (!waiting) return false
      if (!set(storage, key, waiting)) {
        if (!refused && opens()) onFull(waiting.length)
        refused = true
        return false
      }
      waiting = ''
      if (refused) last = -Infinity // The next `poll` does not wait for the end of the 5 s.
      refused = false
      return wrote = true
    },
    /** Another page of this game wrote a newer save. This page writes nothing more: load it again. */
    changed(event) { return event.key === key && (old = true) },
    /**
     * The start of the game failed. The answer is true if a start without the save can work: load the page again.
     * Only when that start works, the save goes away. `rules`: the code of the game stopped. Only then the save can be the cause: a fault
     * of the GPU or of the network can be gone at the next start, and that start would cost all progress.
     */
    failed(rules) {
      if (tries || !rules) { set(session, trial, ''); return false }
      return given !== '' && set(session, trial, given)
    },
    /** The game runs. A save that stopped it goes beside the new one, for a person who looks for the cause. A newer one stays. */
    started() {
      if (!tries) return
      if (get(storage, key) === given && set(storage, `${key}.refused`, given)) set(storage, key, '')
      set(session, trial, '')
    },
  }
}

/** `zh-Hans-CN` is `zh-Hans`: a code has 8 letters at most. */
function short(code) {
  const parts = code.split('-')
  while (parts.join('-').length > 8) parts.pop()
  return parts.join('-')
}

/** The save of Afterglow from before 2026-12-28, the only one with JSON. Its scales had their start at 6 and 8, not at 10. */
function fromJson(text) {
  const rows = []
  const add = (name, value) => { if (Number.isFinite(Number(value ?? NaN))) rows.push(`${name}=${Number(value)}\n`) }
  const scale = (value, start) => value === undefined ? undefined : Math.min(10, Math.round(value * 10 / start))
  try {
    const { settings: s = {}, records = [] } = JSON.parse(text)
    add('settings.music', scale(s.music, 6))
    add('settings.sound', scale(s.sound, 8))
    if (s.shake === false) add('settings.calm', 1)
    add('settings.quality', s.quality)
    add('ghost', s.ghost)
    add('paint', s.paint)
    for (const r of records) {
      if (!r?.level) continue
      add(`${r.level}.done`, r.done ?? r.time > 0)
      for (const name of ['cells', 'edition', 'time', 'rules']) add(`${r.level}.${name}`, r[name])
      for (const name of ['rows', 'splits']) if (Array.isArray(r[name])) rows.push(`${r.level}.${name}=${r[name].join(',')}\n`)
    }
  } catch { /* A damaged text gives the lines before the damage. */ }
  return rows.join('')
}
