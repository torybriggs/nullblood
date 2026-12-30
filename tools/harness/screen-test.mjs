// The rules know the screen (`Input.screen`): a run in Chrome with a turn of the phone and no contact, and its recording again in Node and in Chrome.
// Needs the build of Kite.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEVICES, root } from '../lib/files.mjs'
import { openGame } from '../lib/browser.mjs'
import { smallGame } from '../lib/sheet.mjs'
import { plan } from './replay.mjs'
import { advance, nodeGame, segments } from './run.mjs'

const GAME = 'screentest'
smallGame(GAME, [], `/// It adds up what the rules see, so one tick with another screen changes the end.
pub struct World { t: u32 = 0, sum: f32 = 0.0, screen: nullblood.Screen = nullblood.Screen {}, contact: f32 = 0.0 }
impl nullblood.Sim for World {
    fn open(_seed: u32) -> World { World {} }
    fn tick(mut w: World, input: nullblood.Input) {
        w.t += 1
        w.screen = input.screen
        w.contact = input.width
        w.sum += input.screen.width * w.t.to_f32()
    }
    fn state(w: World) -> str { "{\\"t\\":\${w.t},\\"sum\\":\${w.sum},\\"width\\":\${w.screen.width},\\"height\\":\${w.screen.height},\\"contact\\":\${w.contact}}" }
}
/// The clip and what comes after it: a canvas of the old size refuses both after a turn.
/// A draw makes the canvas, so the first picture and the one after a turn wait for their pipelines.
pub struct Picture { c: Option<nullblood.r2d.Canvas> = .None }
impl nullblood.View<World> for Picture {
    fn open(_w: World, mut _gpu: nullblood.gfx.Gpu) -> Picture { Picture {} }
    fn resize(mut p: Picture, mut _gpu: nullblood.gfx.Gpu) { p.c = .None }
    fn draw(mut p: Picture, _w: World, mut gpu: nullblood.gfx.Gpu, _alpha: f32) {
        let c = std.mem.replace(mut p.c, .None) ?? nullblood.r2d.Canvas.open(mut gpu, nullblood.r2d.Atlas.new(64), false, false)
        c.begin(gpu, nullblood.r2d.Camera {})
        c.hud()
        let (w, h) = c.hud_size()
        c.clip(nullblood.r2d.Area { x: w * 0.5, y: 0.0, w, h })
        c.rect(w * 0.5, h * 0.5, w, h, nullblood.r2d.Style.of(nullblood.r2d.GOLD))
        c.unclip()
        c.circle(20.0, 20.0, 10.0, nullblood.r2d.Style.of(nullblood.r2d.WHITE))
        c.end(mut gpu)
        p.c = .Some(move c)
    }
}
`)
const folder = mkdtempSync(join(tmpdir(), 'nullblood-screen-')), file = join(folder, 'run.json')
const [tall, wide] = ['phone', 'phone-land'].map((d) => DEVICES[d].slice(0, 2))
const { browser, page, errors } = await openGame(GAME, { device: 'phone', query: 'telemetry=0&record&scale=2' })
const home = page.url().split('?')[0]
try {
  /** The run after `n` more ticks. The live loop finds the new size itself, so the page must not be paused. */
  const after = async (n) => {
    const from = await page.evaluate(() => nullblood.log().ticks)
    await page.waitForFunction((to) => nullblood.log().ticks >= to, from + n)
    return page.evaluate(() => nullblood.log())
  }
  const seen = ({ final: { state } }) => [state.width, state.height, state.contact]
  assert.deepEqual(seen(await after(10)), [...tall, 0])
  await page.setViewportSize({ width: wide[0], height: wide[1] })
  await page.waitForFunction((width) => nullblood.log().final.state.width === width, wide[0])
  const log = await after(20)
  assert.deepEqual(seen(log), [...wide, 0])
  assert.equal(log.events.filter((e) => e[1] === 'screen').length, 1)
  const again = advance({ start: 0, stop: log.ticks, events: log.events }, { ...await nodeGame(log), draw: undefined })
  assert.deepEqual(again.snapshot.state, log.final.state)
  assert.equal(again.hash, log.hash)
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []) // `smallGame` builds no `synth.wasm`.

  // The recording in Chrome, on a page with the first size, as `tools/play` does it: the canvas turns with the run, and the clip fits it.
  writeFileSync(file, JSON.stringify(log))
  const { info, events } = plan(GAME, { replay: file })
  await page.goto(`${home}?paused&seed=${info.seed}&quality=${info.quality}&scale=${info.scale}`)
  await page.waitForFunction(() => window.nullblood && document.body.dataset.state)
  await page.evaluate(([seed, start]) => nullblood.reset(seed, start), [info.seed, info.start])
  const sizes = []
  for (const part of segments(events, [1, info.ticks])) {
    const { hash } = await page.evaluate(advance, part)
    const png = Buffer.from((await page.evaluate(() => nullblood.capture())).split(',')[1], 'base64')
    sizes.push([png.readUInt32BE(16), png.readUInt32BE(20)])
    if (part.stop === info.ticks) assert.equal(hash, log.hash)
  }
  assert.deepEqual(sizes, [tall, wide].map((s) => s.map((n) => n * 2)))
  assert.deepEqual(await page.evaluate(() => nullblood.errors), [])

  // A turn directly after the start, while the first picture waits for its pipelines: that picture keeps the old size.
  await page.evaluate(async ([seed, start, turn]) => {
    nullblood.reset(seed, start); nullblood.draw(); nullblood.step(0, [turn])
    await nullblood.capture()
  }, [info.seed, info.start, events.find((e) => e[1] === 'screen').slice(1)])
  assert.deepEqual(await page.evaluate(() => nullblood.errors), [])

  // A picture of a paused page finds the new size too, and the recording has it.
  await page.goto(`${home}?paused&record&scale=2`)
  await page.waitForFunction(() => window.nullblood && document.body.dataset.state)
  await page.setViewportSize({ width: tall[0], height: tall[1] })
  const still = await page.evaluate(async () => { await nullblood.capture(); nullblood.step(1); return nullblood.log() })
  assert.deepEqual([seen(still), still.events.map((e) => e[1])], [[...tall, 0], ['screen']])

  // The pause menu asks for the screen too. In Kite: open the settings, turn, and tap a switch at its new place. The same in native Blood.
  const tap = (tick, x, y, [w, h]) => [[tick, 1, x / w, y / h, w, h, true], [tick + 2, 1, x / w, y / h, w, h, false]]
  writeFileSync(file, JSON.stringify({ version: 2, game: 'kite', seed: 1, quality: 1, scale: 2, device: 'phone', ticks: 140, start: { screen: [764, 1160, 2, 0, 0, 0, 0], saved: '', debug: '' },
    events: [[2, 'Escape', true], [4, 'Escape', false], ...tap(40, 191, 370, tall), [80, 'screen', [1188, 736, 2, 0, 59, 21, 59]], ...tap(100, 400, 170, wide)] }))
  const kite = JSON.parse(execFileSync(join(root, 'tools/play'), ['kite', '--built', '--headless', '--native', '--replay', file, '--state', join(folder, 'state.json')]))
  assert.deepEqual([kite.native, kite.state.menu.sheet, kite.state.menu.calm], ['matched', 'settings', true])
  console.log(`the rules see ${tall.join(' x ')}, then ${wide.join(' x ')} after a turn, with no contact, and the replay in Node, native Blood and Chrome is the same`)
} finally { await browser.close(); for (const dir of [join(root, 'dist', GAME), folder]) rmSync(dir, { recursive: true, force: true }) }
