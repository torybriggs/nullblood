// Runs Blender with no window and with its factory settings. Blender is optional: `blender()` gives nothing if it is absent.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { root } from './files.mjs'

/** The program of Blender: $BLENDER, or the newest one of this computer. */
export function blender() {
  if (process.env.BLENDER) return existsSync(process.env.BLENDER) ? process.env.BLENDER : undefined
  const apps = existsSync('/Applications') ? readdirSync('/Applications').filter(a => /^Blender.*\.app$/.test(a)) : []
  const newest = apps.sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map(a => join('/Applications', a, 'Contents/MacOS/Blender')).filter(existsSync)
  const path = spawnSync('which', ['blender'], { encoding: 'utf8' }).stdout.trim()
  return newest[0] ?? (path || undefined)
}

/** `export`: a .blend or a .py to a .glb. `open`: a .glb to a .blend. It gives { faults, error }. */
export function convert(mode, from, to) {
  const program = blender()
  if (!program) return { faults: [], error: 'Blender is not on this computer. Install it, or put its program in BLENDER.' }
  const open = extname(from) === '.blend' ? [resolve(from)] : []
  const r = spawnSync(join(root, 'tools/cpu'), [program, '--background', '--factory-startup', '--offline-mode', ...open, '--python-exit-code', '1', '--python', join(root, 'tools/lib/blender.py'), '--', mode, resolve(from), resolve(to)],
    { encoding: 'utf8', maxBuffer: 1 << 28 })
  const line = r.stdout?.split('\n').find(l => l.startsWith('NULLBLOOD '))
  if (!line) return { faults: [], error: (r.stderr || r.stdout || 'no answer').trim().split('\n').slice(-3).join('\n') }
  return JSON.parse(line.slice('NULLBLOOD '.length))
}
