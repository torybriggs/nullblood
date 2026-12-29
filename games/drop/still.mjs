#!/usr/bin/env node
// Takes pictures of the live drop with a transparent ground, through `mount.js`, as a page shows it.
// games/drop/still.mjs                           `.build/drop/still.png` for icons, 1800 x 2200, `assets/still.webp` for a phone, 861 x 1052,
//                                               and `assets/still-large.webp` for a wide screen, 1296 x 1584
// games/drop/still.mjs --ticks 4,20,60 [--size 450x550] [--out FOLDER]   one PNG for each tick
// games/drop/still.mjs --program live --piece 2 --rest 109 --still 800x889 --to games/head/assets/still.webp      the still of another program that `mount.js` shows
// games/drop/still.mjs --piece 2 --still 861x1052 --to games/drop/assets/full.webp      the drop full of gold
// Build the program first: tools/build drop.
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { args } from '../../tools/lib/args.mjs'
import { openChrome } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'
import { servePages } from '../../tools/lib/pages.mjs'
import { underGPU } from '../../tools/harness/run.mjs'

const { values: o } = args(import.meta.url, { options: {
  program: { type: 'string', default: 'drop' }, piece: { type: 'string', default: '1' }, rest: { type: 'string', default: '109' }, still: { type: 'string' }, to: { type: 'string' },
  ticks: { type: 'string' }, size: { type: 'string' }, out: { type: 'string', default: join(root, '.build/drop') },
} })
await underGPU([], true)
await mkdir(o.out, { recursive: true })

const blank = join(root, 'games/drop/blank.html')
const server = await servePages((path) => (path === '/index.html' ? blank : join(root, 'dist', path)))
const browser = await openChrome(['--enable-unsafe-webgpu'])
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  page.on('console', (m) => console.error(`[${m.type()}] ${m.text()}`))
  await page.goto(server.base)
  /** The drop is beside the window: no frame runs between two pictures, and it is not so far that it ends. */
  const take = (size, tick) => page.evaluate(async ([program, piece, tick, width, height]) => {
    const { mount } = await import('/drop/assets/mount.js')
    const place = document.body.appendChild(document.createElement('div'))
    place.style.cssText = `position:absolute;right:100%;width:${width}px;height:${height}px`
    const drop = mount(place, { program: `../../${program}/game.wasm`, piece, scale: 1 })
    await drop.ready
    const { game, canvas } = drop.live
    game.step(tick)
    game.draw(0)
    const copy = new OffscreenCanvas(width, height)
    copy.getContext('2d').drawImage(canvas, 0, 0)
    drop.stop()
    place.remove()
    const bytes = new Uint8Array(await (await copy.convertToBlob()).arrayBuffer())
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }, [o.program, Number(o.piece), tick ?? Number(o.rest), ...size.split('x').map(Number)])
  const save = async (name, size, tick) => {
    const file = join(o.out, name)
    await writeFile(file, Buffer.from(await take(size, tick), 'base64'))
    console.log(file)
    return file
  }
  // The alpha of the thin lines is most of the file. At 30 they look the same as at 90, and at 0 they break.
  const still = async (to, size) => execFileSync('cwebp', ['-quiet', '-q', '78', '-sharp_yuv', '-alpha_q', '30', '-m', '6', await save(`${basename(to, '.webp')}-page.png`, size), '-o', join(root, to)])
  if (o.ticks) for (const tick of o.ticks.split(',').map(Number)) await save(`at-${String(tick).padStart(3, '0')}.png`, o.size ?? '450x550', tick)
  else if (o.to) await still(o.to, o.still)
  else {
    await save('still.png', '1800x2200')
    await still('games/drop/assets/still.webp', '861x1052')
    await still('games/drop/assets/still-large.webp', '1296x1584')
  }
} finally {
  await browser.close()
  server.close()
}
