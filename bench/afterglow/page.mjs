#!/usr/bin/env node
// Makes all files in dist/ that the test "Original against Nullblood" of /bench/ needs: node bench/afterglow/page.mjs [--built]
// They are dist/afterglow (the port), dist/afterglow-original (a build of a copy of the original) and dist/bench.
// `--built` uses the port that is in dist/. The other games of dist/ do not change.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { root } from '../../tools/lib/files.mjs'
import { makeOriginal } from './original.mjs'

const dist = join(root, 'dist')

export function makePage({ built }) {
  if (!built) execFileSync(join(root, 'tools/cpu'), [join(root, 'tools/build'), 'afterglow'], { stdio: ['ignore', 2, 2] })
  makeOriginal()
  cpSync(join(root, 'site/bench'), join(dist, 'bench'), { recursive: true })
  writeFileSync(join(dist, 'bench/plays.json'), execFileSync(process.execPath, [join(root, 'tools/lib/plays.mjs')]))
  writeFileSync(join(dist, 'bench/games.json'), JSON.stringify(readdirSync(dist).filter((game) => existsSync(join(dist, game, 'game.wasm')))))
}

if (process.argv[1] === import.meta.filename) {
  const { values } = args(import.meta.url, { options: { built: { type: 'boolean', default: false } } })
  makePage(values)
}
