// Puts the files of a game into its build: node tools/lib/assets.mjs <game> <folder>
// These are its own `assets/`, those of each other game that it needs (`Dep`), and the recordings of the band if one of them plays it.
import { cpSync, globSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { root } from './files.mjs'
import { atRoot, files, folders, packages } from './packages.mjs'

const BAND = 'engine/audio/band.m4a'

/** Can this code ask for the file `name`? A name can have a part that the code fills in: "$name-512.webp". */
export function asks(code, name) {
  for (const [, text] of code.matchAll(/"([^"\n]*\.\w+)"/g)) {
    if (text === name) return true
    if (text.includes('$') && RegExp(`^${text.split(/\$\{[^}]*\}|\$\w+/).map((t) => t.replace(/[^\w]/g, '\\$&')).join('.*')}$`).test(name)) return true
  }
  return false
}

/** The files of a game: [path in the repository, path in `assets/`]. Its own file goes before one with the same name of a game that it needs. */
export const assets = (game) => atRoot(() => {
  const own = `games/${game}`, needs = folders(packages(), own).filter((d) => d.startsWith('games/') && d !== own), all = new Map()
  const code = new Map([own, ...needs].map((d) => [d, files(`${d}/**/*.blood`).map((f) => readFileSync(f, 'utf8')).join('\n')]))
  /** Two pictures for two pages are no fault. But if the code can ask for this name, the code of one game would get the file of the other. */
  const put = (name, from, asked) => {
    const other = all.get(name)
    if (!other) all.set(name, from)
    else if (asked(other) && !readFileSync(other).equals(readFileSync(from))) throw Error(`${game} needs ${other} and ${from}: two files with one name. Give one of them another name.`)
  }
  for (const dir of code.keys()) {
    for (const from of globSync(`${dir}/assets/**/*`).filter((f) => statSync(f).isFile()).sort()) {
      const name = from.slice(dir.length + '/assets/'.length)
      if (/^LICENSE/.test(name) && dir !== own) all.set(`${basename(dir)}-${name}`, from) // Each license goes with its files.
      else put(name, from, (other) => [own, dir, other.split('/').slice(0, 2).join('/')].some((d) => asks(code.get(d), name)))
    }
  }
  if ([...code.values()].some((c) => /\.band\(|\.sleeper_[a-z]+\(/.test(c))) put(basename(BAND), BAND, () => true)
  return [...all].map(([name, from]) => [from, name])
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [game, to] = process.argv.slice(2)
  try {
    for (const [from, name] of assets(game)) cpSync(join(root, from), join(to, name), { preserveTimestamps: true })
  } catch (e) { console.error(`assets: ${e.message}`); process.exit(1) }
}
