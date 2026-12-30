// The small complete games of the skill, from which each new game starts.
import { cpSync, globSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { root } from './files.mjs'

/** Copies the starter `kind` (2d or 3d) to the folder `to`. The name of the folder is the name of the game. */
export function copyStarter(kind, to) {
  const name = basename(to)
  cpSync(join(root, 'skills/nullblood/assets/game' + kind), to, { recursive: true })
  for (const file of globSync(to + '/*.blood')) writeFileSync(file, readFileSync(file, 'utf8').replaceAll('starter', name).replace('wordmark("FLIP"', `wordmark("${name.toUpperCase()}"`))
}
