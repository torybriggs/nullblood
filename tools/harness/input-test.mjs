// Regression cases of the first review of the architecture. Use the Spin build.
import assert from 'node:assert/strict'
import { openGame } from '../lib/browser.mjs'
import { hash } from '../../host/wasm.js'
import { advance, nodeGame, underGPU } from './run.mjs'

await underGPU([], true)
const { page, browser, errors } = await openGame('spin', { device: 'phone', query: 'paused&record' })
try {
  const [empty, both] = await page.evaluate(() => {
    const shot = events => {
      nullblood.reset(1)
      nullblood.step(1, events)
      return { snap: nullblood.snapshot(), hash: nullblood.hash() }
    }
    return [shot([]), shot([['ArrowLeft', true], ['ArrowRight', true]])]
  })
  assert.deepEqual(empty.snap.state, both.snap.state)
  assert.notEqual(empty.hash, both.hash)
  for (const { snap, hash: expected } of [empty, both]) {
    assert.equal(hash(JSON.parse(JSON.stringify(snap))), expected)
  }

  await page.evaluate(() => nullblood.reset())
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('Control')
  await page.keyboard.up('ArrowRight')
  await page.keyboard.up('Control')
  await page.keyboard.down('Space')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.keyboard.up('Space')
  const keys = await page.evaluate(() => nullblood.snapshot().input)
  assert.deepEqual(keys.down, [])
  assert.deepEqual(keys.gone, ['ArrowRight', 'ControlLeft', 'Space'])

  const client = await page.context().newCDPSession(page)
  const touchPoints = [{ id: 1, x: 40, y: 240 }, { id: 2, x: 300, y: 300 }]
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
  const fingers = await page.evaluate(() => { nullblood.step(); return nullblood.snapshot().input.pointers })
  assert.deepEqual(fingers.map((p) => p.mouse), [undefined, undefined])
  assert.ok(Math.abs(fingers[1].at.px - 300) < 0.01, `finger at ${fingers[1].at.px}`)
  await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  // The mouse in the same run: a move and a press before a tick, and the release after it.
  await page.mouse.move(100, 200)
  await page.mouse.down()
  const clicked = await page.evaluate(() => { nullblood.step(); return nullblood.snapshot().input.pointers.at(-1) })
  assert.deepEqual([clicked.mouse, clicked.held], [true, true])
  await page.mouse.up()
  const log = await page.evaluate(() => { nullblood.step(); return nullblood.log() })
  assert.deepEqual(log.final.input.pointers, [])
  assert.deepEqual(log.events.map(e => e[0]), [...Array(10).fill(0), 1, 1, 1, 1, 1, 1, 1, 1, 2]) // The mouse: two and one. Each cancelled finger is `:lost` on, `:lost` off, and up.
  // Play the recorded browser events again, including the cancel between ticks.
  const node = await nodeGame({ ...log, device: 'phone' })
  const replay = advance({ start: 0, stop: log.ticks, events: log.events }, node)
  assert.deepEqual(replay.snapshot, log.final)
  assert.equal(replay.hash, log.hash)

  const pad = await page.evaluate(async () => {
    const { bindInput } = await import('./input.js')
    const events = []
    const mock = { key: (code, down) => events.push([code, down]), ticks: () => 0 }
    const controls = bindInput(document.createElement('canvas'), mock)
    let pads = [{ buttons: [{ pressed: true }], axes: [-0.8, 0] }]
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads })
    controls.poll()
    controls.poll()
    pads = [{ buttons: Object.assign(Array(16).fill({ pressed: false }), { 14: { pressed: true } }), axes: [0, 0] }]
    controls.poll()
    pads = []
    controls.poll()
    delete navigator.getGamepads
    return events
  })
  assert.deepEqual(pad, [[':padX=-0.81', true], ['PadA', true], ['PadLeft', true], [':padX=0', true], ['PadA', false], ['PadCrossLeft', true], ['PadLeft', false], ['PadCrossLeft', false]])
  assert.deepEqual(errors, [])
  console.log(`Spin input, tick 1, idle ${empty.hash}, both arrows ${both.hash}, Ctrl, blur, two contacts, the mouse, replay and gamepad mock passed`)
} finally { await browser.close() }
