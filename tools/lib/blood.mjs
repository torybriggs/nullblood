// The version of Blood and the build stores of this checkout. `blood.sh` gives the same to a shell program and has the reason.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { root } from './files.mjs'

process.umask(process.umask() | 0o022)
export const version = /^ *toolchain: "([\d.]+)"/m.exec(readFileSync(join(root, 'workspace.blood'), 'utf8'))[1]
/** The folder with one store for each build, or with `kind` 'tests' for each group of tests. */
export const stores = (kind = 'build') =>
  join(homedir(), '.cache/ichor', kind, createHash('sha1').update(`${root.replace(/\/$/, '')}\n${version}\n`).digest('hex').slice(0, 12))
/** The text of `workspace.blood` for a copy of some packages. */
export const workspace = (...members) => `Workspace { members: ${JSON.stringify(members)}, toolchain: "${version}" }\n`
/** For each test, in ms. The usual limit of Blood is 30 s. That is too short on a full or hot Mac: there the longest tests need 45 s (2026-12-30). */
export const TEST_LIMIT = '120000'
/** The tests run in release mode, as a player gets the game: the same faults and numbers, and the long tests end many times sooner. A tool gives the debug mode with `--debug`. */
export const testMode = (debug) => debug ? [] : ['--release']
/** For a failed test in release mode. */
export const debugHint = (command) => `With --debug, a failed test also gives the names in its backtrace and the output of dbg: ${command} --debug`
