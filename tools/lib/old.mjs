// Records and builds from before 2026-12-29 have the old names. Each tool that reads them uses these functions, and
// writes nothing back.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** The engine was `ichor` until 2026-12-29, and these games had another folder. */
export const OLD = { slumberfell: 'wold', heartstitch: 'marrow' }

/** The id of a game today, from the id in an old link or an old record. */
export const newName = (id) => Object.keys(OLD).find((name) => OLD[name] === id) ?? id

/** A stored row, visit, report or log with the ids of today. */
export function newRecord(record) {
  for (const [part, names] of [[record, ['game', 'target', 'step', 'plan']], [record?.env, ['game']], [record?.log, ['game']]])
    for (const name of names) if (typeof part?.[name] === 'string') part[name] = newName(part[name])
  return record
}

/** The folder of `game` in a copy of `dist/`, which can be an old one. */
export const folderOf = (dist, game) => existsSync(join(dist, game)) || !OLD[game] || !existsSync(join(dist, OLD[game])) ? game : OLD[game]

/** A script that runs before a page: the page of an old build then has its agent interface as `window.nullblood` too. */
export const agent = () => Object.defineProperty(window, 'ichor', { get: () => window.nullblood, set: (it) => { window.nullblood = it } })
