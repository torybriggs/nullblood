// The edge filter keeps thin lines whole: posts of 1, 2 and 3 pixels, a line of one pixel near 45 degrees and one that is almost horizontal,
// in 9 pictures of a slow camera. Dark lines before a wall, and light lines before a dark wall; at the full size, and enlarged from 3/4.
// The truth is the same picture with 9 samples for each pixel. The light of a line is counted as the screen shows it.
// tools/harness/edges-test.mjs [--look]   (`--look` prints the numbers with no check, and writes .build/edges/*.png)
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../lib/files.mjs'
import { openGame } from '../lib/browser.mjs'
import { smallGame } from '../lib/sheet.mjs'

const GAME = 'edgestest', [WIDE, HIGH] = [640, 240], look = process.argv.includes('--look'), BIG = 3, STEP = 0.23
// A unit of the scene is one pixel of the canvas. `x` is the middle, `long` the length, and `lean` the angle from upright.
const LINES = [[1, 0.04], [2, 0.04], [3, 0.04], [1, 0.12], [2, 0.12], [3, 0.12]].map(([wide, lean], i) => ({ name: `post of ${wide}, lean ${lean}`, wide, lean, x: -290 + 50 * i, long: 200, box: [20, 60] }))
LINES.push({ name: 'line of 1, near 45 degrees', wide: 1, lean: 0.72, x: 80, long: 200, box: [60, 60] },
  { name: 'line of 1, almost horizontal', wide: 1, lean: 1.52, x: 230, long: 160, box: [60, 20], flat: true })
// The light of the line and of the wall behind it. A scene with one sample has no more light than 4.
const LIGHTS = [[0.02, 0.6], [0.02, 4], [4, 0.02], [0.6, 0.02]]
smallGame(GAME, [], `pub struct World { x: f32 = 0.0, scale: f32 = 1.0, wall: f32 = 5.0, line: f32 = 0.02, soft: bool = true }
impl nullblood.Sim for World {
    fn open(_seed: u32) -> World { World {} }
    fn tick(mut _w: World, _input: nullblood.Input) {}
    fn state(w: World) -> str { "{\\"x\\":\${w.x}}" }
    fn knobs(mut w: World, mut k: nullblood.feel.Knobs) { k.number("x", mut w.x, 0.0, 10.0); k.number("size", mut w.scale, 0.1, 1.0); k.number("wall", mut w.wall, 0.0, 20.0); k.number("line", mut w.line, 0.0, 20.0); k.switch("soft", mut w.soft) }
}
pub struct Picture { s: nullblood.r3d.Scene, wall: nullblood.r3d.MaterialId, line: nullblood.r3d.MaterialId, scale: f32 = 1.0 }
impl nullblood.View<World> for Picture {
    fn open(_w: World, mut gpu: nullblood.gfx.Gpu) -> Picture {
        let s = nullblood.r3d.Scene.open_plain(mut gpu, false, 1)
        s.grade.agx = false
        s.bloom = 0.0
        s.sun.power = 0.0
        s.sky.bright = 0.0
        s.fog.density = 0.0
        s.scale = 1.0
        let wall = s.material(nullblood.r3d.Material { color: math.Vec3.ZERO, rough: 1.0, glow: math.Vec3.ONE })
        let line = s.material(nullblood.r3d.Material { color: math.Vec3.ZERO, rough: 1.0, glow: math.Vec3.splat(0.02) })
        let _ = s.place(s.mesh(nullblood.r3d.box(900.0, 600.0, 2.0)), nullblood.r3d.Instance { at: math.Vec3.new(0.0, 0.0, -2.0), material: wall })
        for (wide, long, x, lean) in [${LINES.map(l => `(${l.wide.toFixed(1)}f32, ${l.long.toFixed(1)}f32, ${l.x.toFixed(1)}f32, ${l.lean}f32)`).join(', ')}] {
            let _ = s.place(s.mesh(nullblood.r3d.box(wide, long, 0.1)), nullblood.r3d.Instance { at: math.Vec3.new(x, 0.0, 0.0), turn: math.Quat.from_rotation_z(lean), material: line })
        }
        Picture { s: move s, wall, line }
    }
    fn resize(mut p: Picture, mut gpu: nullblood.gfx.Gpu) { p.s.resize(mut gpu) }
    fn draw(mut p: Picture, w: World, mut gpu: nullblood.gfx.Gpu, _alpha: f32) {
        if p.scale != w.scale { p.scale = w.scale; p.s.scale = w.scale; p.s.resize(mut gpu) }
        p.s.set_material(p.wall, nullblood.r3d.Material { color: math.Vec3.ZERO, rough: 1.0, glow: math.Vec3.splat(w.wall) })
        p.s.set_material(p.line, nullblood.r3d.Material { color: math.Vec3.ZERO, rough: 1.0, glow: math.Vec3.splat(w.line) })
        p.s.grade.smooth = w.soft
        let eye = math.Vec3.new(w.x, 0.0, 1000.0)
        p.s.camera = nullblood.r3d.Camera { eye, target: math.Vec3.new(w.x, 0.0, 0.0), fov: 2.0 * (${HIGH / 2}.0f32 / 1000.0).atan(), near: 10.0 }
        p.s.draw(mut gpu)
    }
}
`)
const small = await openGame(GAME, { size: [WIDE, HIGH], query: 'paused&scale=1' })
const large = await openGame(GAME, { size: [WIDE * BIG, HIGH * BIG], query: 'paused&scale=1' })
await large.page.evaluate(() => nullblood.tune('soft', 0))
const capture = ({ page }, knobs, times) => page.evaluate(async ([knobs, times]) => {
  for (const [name, value] of Object.entries(knobs)) nullblood.tune(name, value)
  nullblood.step(1)
  nullblood.draw()
  const img = new Image()
  img.src = await nullblood.capture()
  await img.decode()
  const g = new OffscreenCanvas(img.width, img.height).getContext('2d')
  g.drawImage(img, 0, 0)
  const from = g.getImageData(0, 0, img.width, img.height).data, wide = img.width / times, high = img.height / times
  // The mean of the light of each pixel.
  const light = new Array(wide * high).fill(0)
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) light[Math.floor(y / times) * wide + Math.floor(x / times)] += (from[(y * img.width + x) * 4 + 1] / 255) ** 2.2 / times ** 2
  return { light, png: img.src.split(',')[1], wide }
}, [knobs, times])
const mean = (list) => list.reduce((a, b) => a + b) / list.length
/** How many pixels of light or dark each step along the line has. */
const amounts = ({ light }, { x, box: [bx, by], flat }, contrast) => {
  const all = []
  for (let v = -(flat ? bx : by); v < (flat ? bx : by); v++) {
    let sum = 0
    for (let u = -(flat ? by : bx); u < (flat ? by : bx); u++) { const [px, py] = flat ? [v, u] : [u, v]; sum += (light[(HIGH / 2 + py) * WIDE + WIDE / 2 + x + px] - contrast.wall) / (contrast.line - contrast.wall) }
    all.push(sum)
  }
  return all
}
const wrong = (a, b, { x, box: [bx, by] }) => {
  let sum = 0
  for (let v = -by; v < by; v++) for (let u = -bx; u < bx; u++) { const i = (HIGH / 2 + v) * WIDE + WIDE / 2 + x + u; sum += Math.abs(a.light[i] ** (1 / 2.2) - b.light[i] ** (1 / 2.2)) }
  return sum * 255 / (2 * (bx > by ? bx : by))
}
try {
  mkdirSync(join(root, '.build/edges'), { recursive: true })
  for (const [line, wall] of LIGHTS) for (const size of [1, 0.75]) {
    // A new size or light needs one picture before it is in all targets.
    await Promise.all([capture(small, { wall, line, size, x: 0 }, 1), capture(large, { wall, line, x: 0 }, BIG)])
    const rows = LINES.map(() => ({ got: [], truth: [], wrong: [] }))
    for (let f = 0; f < 9; f++) {
      const [got, truth] = await Promise.all([capture(small, { wall, line, size, x: f * STEP }, 1), capture(large, { wall, line, x: f * STEP }, BIG)])
      assert.equal(got.wide, WIDE); assert.equal(truth.wide, WIDE)
      if (look && f === 4) for (const [name, { png }] of [['', got], ['-truth', truth]]) writeFileSync(join(root, `.build/edges/${line}-${wall}-${size}${name}.png`), Buffer.from(png, 'base64'))
      const ends = truth.light.reduce(([a, b], c) => [Math.min(a, c), Math.max(b, c)], [1, 0]), contrast = { wall: ends[+(wall > line)], line: ends[+(wall < line)] }
      for (const [i, l] of LINES.entries()) {
        rows[i].got.push(...amounts(got, l, contrast)); rows[i].truth.push(...amounts(truth, l, contrast)); rows[i].wrong.push(wrong(got, truth, l))
      }
    }
    for (const [i, { name, wide }] of LINES.entries()) {
      const { got, truth, wrong } = rows[i], part = mean(got) / mean(truth), least = Math.min(...got) / mean(truth)
      const text = `line ${line} before ${wall}, picture ${size}, ${name}: ${(part * 100).toFixed(0)} % of the truth, the thinnest place ${(least * 100).toFixed(0)} %`
      if (look) console.log(`${text}, error ${mean(wrong).toFixed(1)}`)
      // In the small picture a line of one pixel is thinner than a pixel, so some rows have none of it.
      else if (wide === 1 && size < 1) assert(part > 0.5 && part < 1.1, text)
      else assert(least > 0.4 && part > 0.8 && part < 1.1, text)
    }
  }
  assert.deepEqual([...small.errors, ...large.errors], [])
} finally { await Promise.all([small.browser.close(), large.browser.close()]) }
console.log('thin lines stay whole')
