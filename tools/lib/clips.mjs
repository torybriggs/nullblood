/** The clips of the gallery: site/clips.json. Each has a play, a device, and the second at which its 6 seconds start. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './files.mjs'

export const clips = JSON.parse(readFileSync(join(root, 'site/clips.json')))

/** The first `ticks` of a file with a play. */
function start(file, ticks) {
  const steps = []
  for (const line of readFileSync(join(root, file), 'utf8').split('\n')) {
    const [, count, rest] = line.replace(/#.*/, '').trim().match(/^(\d+) (.+)$/) ?? []
    if (!count) continue
    if (ticks <= 0) break
    steps.push(`${Math.min(count, ticks)} ${rest}`)
    ticks -= count
  }
  return steps.join('; ')
}

/** The clip of a game, its play as text, and the tick `at` of its first picture. */
export function firstOf(game) {
  const clip = clips[game]
  if (!clip) return
  const { play, ticks, script = play && start(play, ticks), device = 'desktop', from = 0, eye, crop, clean, without, light } = clip
  return { script, device, from, eye, crop, clean, without, light, at: Math.round(from * 60) }
}
