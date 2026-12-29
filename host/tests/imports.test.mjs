// Each name that a script imports from a file of ours is there. A tool that no test runs would else stop only when somebody needs it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { root } from '../../tools/lib/files.mjs'

/** `a, b as c, d: e = 1` gives the names on the other side: a, b, d. */
const names = (list) => list.replace(/\/\/.*/g, '').split(',').map((n) => n.trim().split(/\s+as\s+|\s*[:=]\s*/)[0]).filter(Boolean)

function exportsOf(text) {
  const all = new Set()
  for (const [, name] of text.matchAll(/^export (?:async )?(?:function\*?|class) ([\w$]+)/gm)) all.add(name)
  for (const [, line] of text.matchAll(/^export (?:const|let) (?!\{)(.*)/gm)) for (const [, name] of line.matchAll(/(?:^|, )([\w$]+)(?= =|,|$)/g)) all.add(name) // `a = 1, b = 2`
  for (const [, list] of text.matchAll(/^export (?:const|let) \{([^}]*)\}/gm)) for (const n of list.split(',')) all.add(n.split(/[:=]/).at(-1).trim())
  for (const [, list] of text.matchAll(/^export \{([^}]*)\}/gm)) for (const n of list.split(',')) all.add(n.trim().split(/\s+as\s+/).at(-1))
  if (/^export default /m.test(text)) all.add('default')
  return all
}

function importsOf(text) {
  const all = []
  for (const [, first, list, path] of text.matchAll(/^import (?:([\w$]+)(?:, )?)?(?:\{([^}]*)\}|\* as [\w$]+)? ?(?:from )?'(\.[^']+)'/gm)) all.push({ path, names: [...first ? ['default'] : [], ...names(list ?? '')] })
  for (const [, list, path] of text.matchAll(/^export \{([^}]*)\} from '(\.[^']+)'/gm)) all.push({ path, names: names(list) })
  for (const [, list, path] of text.matchAll(/\{([^{}]*)\} = await import\('(\.[^']+)'\)/g)) all.push({ path, names: names(list) })
  return all
}

/** The faults of the files: a map from the path to the text. */
function faults(files) {
  const found = []
  for (const [file, text] of files) for (const { path, names } of importsOf(text)) {
    const target = join(dirname(file), path)
    if (!files.has(target)) {
      if (target.endsWith('.mjs')) found.push(`${file}: no ${target}`) // A .js file can come from the build.
      continue
    }
    const there = exportsOf(files.get(target))
    for (const name of names) if (!there.has(name)) found.push(`${file}: ${target} has no ${name}`)
  }
  return found
}

test('the check finds a name and a file that are not there', () => {
  const files = new Map([
    ['a/one.mjs', "import { x, q, y as z } from './two.mjs'\nimport two from './two.mjs'\nimport './none.mjs'\nconst { w: v } = await import('./two.mjs')"],
    ['a/two.mjs', 'export const x = 1, q = 2\nexport async function w() {}'],
  ])
  assert.deepEqual(faults(files), ['a/one.mjs: a/two.mjs has no y', 'a/one.mjs: a/two.mjs has no default', 'a/one.mjs: no a/none.mjs'])
})

test('each import of our scripts has its file and its names', () => {
  const list = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'tools', 'host', 'native', 'site', 'bench', 'games'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n')
  const files = new Map()
  for (const file of list) {
    if (file.endsWith('imports.test.mjs') || !['', '.js', '.mjs'].includes(extname(file)) || !existsSync(join(root, file))) continue
    const text = readFileSync(join(root, file), 'utf8')
    if (extname(file) || text.startsWith('#!/usr/bin/env node')) files.set(file, text)
  }
  assert.ok(files.size > 150, `only ${files.size} scripts`)
  assert.deepEqual(faults(files), [])
})
