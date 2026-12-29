// Makes the original game for our measurements: node bench/afterglow/original.mjs. Result: .build/original/dist and dist/afterglow-original.
// It builds a copy, and never writes in the folder of the original. The copy has two changes:
// 1. No web font, so it sends nothing to a server of another company. Its text has the font of the system.
// 2. The test interface also gives the game object, so that a script can play the stored keys and see what Auto selects.
import { execFileSync } from 'node:child_process'
import { constants as fs, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../../tools/lib/files.mjs'

export const SOURCE = process.env.ORIGINAL
const copy = join(root, '.build/original')
export const built = join(copy, 'dist')
const CHANGES = [
  ['src/ui/index.ts', '    link.href = FONTS;\n    document.head.append(link);\n', ''],
  ['src/app/game.ts', 'parts: () => ({ renderer', 'parts: () => ({ game: this, renderer'],
]
export const commit = () => execFileSync('git', ['-C', SOURCE, 'log', '-1', '--format=%h'], { encoding: 'utf8' }).trim()

export function makeOriginal() {
  if (!SOURCE) throw Error('ORIGINAL=<folder> must name the folder of the original game. It is not in this repository.')
  const mark = join(copy, 'made-from.txt'), want = `${commit()} ${JSON.stringify(CHANGES)}`
  if (!existsSync(mark) || readFileSync(mark, 'utf8') !== want) {
    rmSync(copy, { recursive: true, force: true })
    mkdirSync(copy, { recursive: true })
    execFileSync('sh', ['-c', 'git -C "$1" archive HEAD | tar -x -C "$2"', '-', SOURCE, copy])
    cpSync(join(SOURCE, 'node_modules'), join(copy, 'node_modules'), { recursive: true, verbatimSymlinks: true, mode: fs.COPYFILE_FICLONE })
    for (const [file, from, to] of CHANGES) {
      const text = readFileSync(join(copy, file), 'utf8')
      if (text.split(from).length !== 2) throw Error(`${file} does not have "${from}" one time`)
      writeFileSync(join(copy, file), text.replace(from, to))
    }
    execFileSync(join(root, 'tools/cpu'), ['npx', 'vite', 'build', '--logLevel', 'error'], { cwd: copy, stdio: ['ignore', 2, 2] })
    writeFileSync(mark, want)
  }
  const served = join(root, 'dist/afterglow-original')
  rmSync(served, { recursive: true, force: true })
  cpSync(built, served, { recursive: true })
}

if (process.argv[1] === import.meta.filename) makeOriginal()
