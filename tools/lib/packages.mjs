// The packages of the workspace, and the files that decide what each one does: its own files and the files of all packages that it needs.
import { constants, cpSync, globSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { root } from './files.mjs'

/** Without the folders `out/`: a benchmark writes them again during a proof, so a file in the list could go away. */
export const files = (...patterns) => globSync(patterns).filter((f) => !f.includes('/out/') && statSync(f).isFile()).sort()

/** The folder of each package: its name, the names that it needs, its own files. */
export function packages() {
  const all = new Map()
  for (const file of ['engine/package.blood', ...globSync('{games,bench,host,web}/*/package.blood').sort()]) {
    const text = readFileSync(file, 'utf8').replace(/\/\/.*/g, '')
    const deps = [...text.matchAll(/\bDep\s*\{\s*name:\s*"([^"]+)"([^}]*)\}/g)]
    const name = /\bname:\s*"([^"]+)"/.exec(text)?.[1]
    if (!name || deps.length !== text.match(/\bDep\b/g)?.length && /\bDep\b/.test(text)) throw Error(`${file}: tools/lib/packages.mjs cannot read this form`)
    // A dependency with `source: .Blood` is a part of the toolchain, and `workspace.blood` names the toolchain.
    all.set(dirname(file), { name, needs: deps.filter((m) => !m[2].includes('source: .Blood')).map((m) => m[1]), files: files(dirname(file) + '/**/*') })
  }
  return all
}

/** The folder `dir` of a package and the folders of all that it needs. */
export function folders(all, dir) {
  const folder = new Map([...all].map(([dir, p]) => [p.name, dir])), seen = new Set(), next = [dir]
  for (const d of next) {
    if (seen.has(d)) continue
    seen.add(d)
    for (const name of all.get(d).needs) {
      if (!folder.has(name)) throw Error(`${d} needs ${name}, and no package has this name`)
      next.push(folder.get(name))
    }
  }
  return [...seen].sort()
}

/** The files of the package in the folder `dir` and of all that it needs. */
export const closure = (all, dir) => folders(all, dir).flatMap((d) => all.get(d).files)

/** Runs `read` in the root of the repository: the patterns of this file start there. */
export function atRoot(read) {
  const here = process.cwd()
  process.chdir(root)
  try { return read() } finally { process.chdir(here) }
}

/** The newest source that decides what a game does: its path and its time. */
export const newest = (game) => atRoot(() => closure(packages(), `games/${game}`)
  .filter((f) => f.endsWith('.blood') && !f.endsWith('_tests.blood')).map((f) => [f, statSync(f).mtime]).sort((a, b) => b[1] - a[1])[0])

/** Copies the packages in the folders `dirs`, and all that they need, into another workspace: a game with the engine, for a test or a page of its own. */
export const copyPackages = (dirs, to) => atRoot(() => {
  const all = packages()
  for (const d of new Set([...dirs.flatMap((dir) => folders(all, dir)), 'package.lock'])) {
    cpSync(d, join(to, d), { recursive: true, mode: constants.COPYFILE_FICLONE, filter: (p) => !p.endsWith('.png') })
  }
})
