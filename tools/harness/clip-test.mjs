// `Canvas.clip` in Chrome, pixel by pixel, on a screen with 3 pixels for each point: red fills the clip, and nothing else.
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../lib/files.mjs'
import { openGame } from '../lib/browser.mjs'
import { smallGame } from '../lib/sheet.mjs'

const GAME = 'cliptest', [WIDE, HIGH] = [300, 200]
// The area in points, and its pixels: x, y, width and height.
const CASES = [
  [[10, 20.1, 100, 50.3], [30, 60, 300, 151]],
  [[-20, 150, 50, 900], [0, 450, 90, 150]],
  [[-50, -50, 900, 900], [0, 0, 900, 600]],
  [[10, 10, 0, 50], null],
  [[10, 10, 50, -50], null],
  [[500, 10, 50, 50], null],
]
smallGame(GAME, [], `/// Each tick shows one area.
pub struct World { t: u64 = 0 }
impl nullblood.Sim for World {
    fn open(_seed: u32) -> World { World {} }
    fn tick(mut w: World, _input: nullblood.Input) { w.t += 1 }
    fn state(w: World) -> str { "{\\"t\\":\${w.t}}" }
}
pub struct Picture { c: nullblood.r2d.Canvas }
impl nullblood.View<World> for Picture {
    fn open(_w: World, mut gpu: nullblood.gfx.Gpu) -> Picture { Picture { c: nullblood.r2d.Canvas.open(mut gpu, nullblood.r2d.Atlas.new(64), false, false) } }
    fn resize(mut p: Picture, mut gpu: nullblood.gfx.Gpu) { p.c.resize(mut gpu) }
    fn draw(mut p: Picture, w: World, mut gpu: nullblood.gfx.Gpu, _alpha: f32) {
        let areas: [[f32; 4]; ${CASES.length}] = [${CASES.map(([a]) => `[${a.map((n) => n.toFixed(1)).join(', ')}]`).join(', ')}]
        let a = areas[w.t % ${CASES.length}]
        p.c.begin(gpu, nullblood.r2d.Camera {})
        p.c.hud()
        p.c.rect(150.0, 100.0, 400.0, 300.0, nullblood.r2d.Style.of(nullblood.r2d.Color { r: 0.0, g: 1.0, b: 0.0 }))
        p.c.clip(nullblood.r2d.Area { x: a[0], y: a[1], w: a[2], h: a[3] })
        p.c.rect(150.0, 100.0, 400.0, 300.0, nullblood.r2d.Style.of(nullblood.r2d.Color { r: 1.0, g: 0.0, b: 0.0 }))
        p.c.unclip()
        p.c.on(1)
        p.c.rect(299.5, 199.5, 1.0, 1.0, nullblood.r2d.Style.of(nullblood.r2d.Color { r: 0.0, g: 0.0, b: 1.0 }))
        p.c.end(mut gpu)
    }
}
`)
const { browser, page, errors } = await openGame(GAME, { size: [WIDE, HIGH], query: 'paused&scale=3' })
try {
  for (const [i, [area, pixels]] of CASES.entries()) {
    if (i) await page.evaluate(() => nullblood.step(1))
    const seen = await page.evaluate(async () => {
      const img = new Image()
      img.src = await nullblood.capture()
      await img.decode()
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
      ctx.drawImage(img, 0, 0)
      const { data, width, height } = ctx.getImageData(0, 0, img.width, img.height)
      let [red, green, blue, x0, y0, x1, y1] = [0, 0, 0, width, height, 0, 0]
      for (let k = 0; k < width * height; k++) {
        const [r, g, b] = data.subarray(k * 4, k * 4 + 3), x = k % width, y = (k - x) / width
        if (r === 255 && !g && !b) { red++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1) }
        if (!r && g === 255 && !b) green++
        if (!r && !g && b === 255) blue++
      }
      return { size: [width, height], red, green, blue, box: red ? [x0, y0, x1 - x0, y1 - y0] : null }
    })
    // The blue point on the next layer is not in the clip. It covers 9 pixels of what is below it.
    const [w, h] = pixels?.slice(2) ?? [0, 0], under = pixels && pixels[0] + w === WIDE * 3 && pixels[1] + h === HIGH * 3
    assert.deepEqual(seen, { size: [WIDE * 3, HIGH * 3], red: w * h - (under ? 9 : 0), green: WIDE * HIGH * 9 - w * h - (under ? 0 : 9), blue: 9, box: pixels }, `the clip ${area}`)
  }
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []) // `smallGame` builds no `synth.wasm`.
  console.log(`${CASES.length} clips fill their pixels and nothing else, also over the border of the screen and with a size of 0`)
} finally { await browser.close(); rmSync(join(root, 'dist', GAME), { recursive: true, force: true }) }
