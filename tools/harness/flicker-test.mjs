// `tools/flicker` finds two surfaces at one place while the camera moves. With 1 cm between them it finds nothing.
// Then the command itself, with Kite. `host/tests/flicker.test.mjs` has the drawn cases.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { flicker } from '../lib/flicker.mjs'
import { openGame } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { read } from '../lib/png.mjs'
import { smallGame } from '../lib/sheet.mjs'

const GAME = 'flickertest'
smallGame(GAME, [], `pub struct World { x: f32 = 0.0, lift: f32 = 0.0 }
impl nullblood.Sim for World {
    fn open(_seed: u32) -> World { World {} }
    fn tick(mut w: World, _input: nullblood.Input) { w.x += 0.012 }
    fn state(w: World) -> str { "{\\"x\\":\${w.x}}" }
    fn knobs(mut w: World, mut k: nullblood.feel.Knobs) { k.number("lift", mut w.lift, 0.0, 1.0) }
}
pub struct Picture { s: nullblood.r3d.Scene, rug: nullblood.r3d.Group, stone: nullblood.r3d.MaterialId }
impl nullblood.View<World> for Picture {
    fn open(_w: World, mut gpu: nullblood.gfx.Gpu) -> Picture {
        let s = nullblood.r3d.Scene.open_plain(mut gpu)
        let floor = s.material(nullblood.r3d.Material { color: math.Vec3.splat(0.7), rough: 1.0 })
        let stone = s.material(nullblood.r3d.Material { color: math.Vec3.new(0.5, 0.05, 0.04), rough: 1.0 })
        let _ = s.place(s.mesh(nullblood.r3d.box(40.0, 1.0, 40.0)), nullblood.r3d.Instance { at: math.Vec3.new(0.0, -0.5, 0.0), turn: TILT(), material: floor })
        let rug = s.group(s.mesh(nullblood.r3d.box(5.0, 1.0, 4.0)), [nullblood.r3d.Instance { material: stone }])
        Picture { s: move s, rug, stone }
    }
    fn resize(mut p: Picture, mut gpu: nullblood.gfx.Gpu) { p.s.resize(mut gpu) }
    fn draw(mut p: Picture, w: World, mut gpu: nullblood.gfx.Gpu, _alpha: f32) {
        p.s.set(p.rug, [nullblood.r3d.Instance { at: math.Vec3.new(0.0, -0.5, 0.0).add(TILT().mul_vec3(math.Vec3.new(0.3, w.lift, 0.7))), turn: TILT().mul(math.Quat.from_rotation_y(0.4)), material: p.stone }])
        p.s.camera = nullblood.r3d.Camera { eye: math.Vec3.new(w.x, 4.0, 9.0), target: math.Vec3.new(w.x, 0.0, 0.0) }
        p.s.draw(mut gpu)
    }
}
fn TILT() -> math.Quat { math.Quat.from_rotation_z(0.03) }
`.replaceAll('TILT', 'tilt'))
const { browser, page, errors } = await openGame(GAME, { size: [480, 300], query: 'paused&scale=1&quality=1' })
try {
  const share = async (lift) => {
    const files = await page.evaluate(async (lift) => {
      nullblood.reset() // Both runs have the same way of the camera.
      nullblood.tune('lift', lift)
      const list = []
      for (let i = 0; i < 8; i++) { nullblood.step(1); nullblood.draw(); list.push((await nullblood.capture()).split(',')[1]) }
      return list.slice(2)
    }, lift)
    const pictures = files.map((f) => read(Buffer.from(f, 'base64')))
    const red = Math.max(...pictures.map(({ data }) => { let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] > data[i + 1] + 40) n++; return n }))
    assert(red > 2000, `the rug is not in the picture: ${red} red pixels`)
    return flicker(pictures)
  }
  const same = await share(0), apart = await share(0.01)
  console.log(`two surfaces at one place: ${(same.share * 100).toFixed(2)} % flickers. 1 cm apart: ${(apart.share * 100).toFixed(3)} %`)
  assert(same.share > 0.01 && same.places.length, 'it did not find two surfaces at one place')
  assert(apart.share < 0.001, 'it finds flicker in a picture that has none')
  assert.deepEqual(errors, [])
} finally { await browser.close() }

const command = (...list) => spawnSync(join(root, 'tools/flicker'), list, { encoding: 'utf8' })
const out = join(root, '.build/kite/flicker-test.png'), run = command('kite', '--built', '--size', '480x300', '--script', '12 right', '--shots', '8-11', '--json', '--out', out)
assert.equal(run.status, 0, run.stderr)
const said = JSON.parse(run.stdout), picture = read(readFileSync(out))
assert(said.percent >= 0 && said.width === 480 && said.height === 300, run.stdout)
assert(said.places.every((p) => p.tick > 8 && p.tick < 11 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1), run.stdout)
assert(picture.w === 480 && picture.h >= 300)
for (const wrong of [['../tools', '--shots', '1-5'], ['kite', '--shots', '1-5', '--at', '3'], ['kite', '--shots', '1-5', '--out', 'kite.mp4']]) assert.equal(command(...wrong).status, 2, `it took ${wrong.join(' ')}`)
