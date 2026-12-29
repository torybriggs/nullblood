#!/usr/bin/env node
// The quick price check for a change of the picture: tools/gpu node bench/afterglow/cost.mjs [--quality medium] [--finish]
// It draws the build in dist/ in Safari on this Mac, at four chapters, and prints ms for one picture at 1600x1200.
// Safari is the browser of the phone, and it runs some WGSL five times as slowly as Chrome. So look here first.
// --finish adds the places around the finish of the first level.
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { root } from '../../tools/lib/files.mjs'
import { FRAMES, withSafari } from '../../tools/lib/safari.mjs'

const { values: o } = args(import.meta.url, { options: { quality: { type: 'string', default: 'medium' }, finish: { type: 'boolean', default: false } } })
cpSync(join(root, 'site/bench'), join(root, 'dist/bench'), { recursive: true })
writeFileSync(join(root, 'dist/bench/plays.json'), execFileSync('node', [join(root, 'tools/lib/plays.mjs')], { cwd: root }))
const port = 5600 + Math.floor(Math.random() * 300)
const server = spawn(join(root, 'tools/serve'), [`${port}`], { stdio: 'ignore' })
process.once('exit', () => server.kill())
// Safari fails when this imports a module that the test page still loads. So it waits first.
const ask = (body) => withSafari(async ({ open, run }) => { await open(`http://localhost:${port}/bench/`); await new Promise((r) => setTimeout(r, 1000)); return run(FRAMES + body) }, 45)
const show = (name, list) => console.log(name.padEnd(12), list.map(([k, v]) => `${k} ${v.toFixed(2)}`).join('   '))
try {
  await new Promise((r) => setTimeout(r, 400))
  show(o.quality, await ask(`
    const { openGame } = await import('/bench/game.js')
    const { win, close } = await openGame('afterglow', 'seed=1&paused&readback=0&quality=${o.quality}')
    const { nullblood } = win, out = []
    await nullblood.settled
    for (const [name, level, ticks] of [['dusk', 1, 420], ['quarry', 5, 400], ['city', 7, 400], ['summit', 11, 300]]) {
      nullblood.reset(1); nullblood.tune('auto', 1); nullblood.tune('level', level); nullblood.step(ticks)
      const times = []
      for (let i = 0; i < 9; i++) {
        const from = performance.now()
        for (let k = 0; k < 6; k++) nullblood.draw()
        await nullblood.idle()
        if (i > 1) times.push((performance.now() - from) / 6)
      }
      out.push([name, times.sort((a, b) => a - b)[3]])
    }
    await close()
    return out`))
  if (o.finish) show('finish', await ask(`
    const { parts } = await import('/bench/parts.js')
    const { data } = await parts('all')
    return Object.entries(data.places).map(([at, p]) => [at, p.pictureMs.p50])`))
} finally { server.kill() }
