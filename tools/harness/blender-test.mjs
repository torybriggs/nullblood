#!/usr/bin/env node
// A model in code goes to a .glb, to Blender, and back to a .glb: the box and the triangles must stay. Then the example of games/labmodel: its
// script must give the same model as the .glb in the game. Without Blender it prints "skipped", and that is a pass.
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { blender, convert } from '../lib/blender.mjs'
import { root } from '../lib/files.mjs'
import { hold } from '../lib/hold.mjs'
import { report, toGlb } from '../lib/modelfile.mjs'

if (!blender()) { console.log('skipped: Blender is not on this computer'); process.exit(0) }
hold('models')
const at = name => join(root, '.build/blender', name)
mkdirSync(at(''), { recursive: true })
const failed = []
function same(title, a, b, most = 0.0005) {
  if (a.error || b.error) return failed.push(`${title}: ${a.error ?? b.error}`)
  for (const key of ['triangles', 'draws', 'pictures', 'bones']) if (a[key] !== b[key]) failed.push(`${title}: ${key} ${a[key]} and ${b[key]}`)
  for (const key of ['low', 'high']) a[key].forEach((x, i) => { if (Math.abs(x - b[key][i]) > most) failed.push(`${title}: ${key} ${a[key]} and ${b[key]}`) })
  if (JSON.stringify(a.clips) !== JSON.stringify(b.clips)) failed.push(`${title}: clips ${JSON.stringify(a.clips)} and ${JSON.stringify(b.clips)}`)
}
function made(mode, from, to) {
  const r = convert(mode, from, to)
  for (const text of [r.error, ...r.faults].filter(Boolean)) failed.push(`${to}: ${text}`)
}

toGlb('labforge.brazier', at('test.glb'))
rmSync(at('test.blend'), { force: true })
made('open', at('test.glb'), at('test.blend'))
made('export', at('test.blend'), at('test-back.glb'))
const code = report(at('test.glb'))
same('code, Blender, .glb', code, report(at('test-back.glb')))
made('export', join(root, 'games/labmodel/source/owl.py'), at('test-owl.glb'))
same('owl.py and owl.glb', report(join(root, 'games/labmodel/assets/owl.glb')), report(at('test-owl.glb')))
if (failed.length) { console.error(failed.join('\n')); process.exit(1) }
console.log(`${code.triangles} triangles went to Blender and back`)
