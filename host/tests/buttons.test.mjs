// The search for buttons that are too small for a finger, in a game of a few lines: tools/harness/buttons.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { controls, FINGER } from '../../tools/harness/buttons.mjs'

/** A screen of 400 x 300 px. A finger down on a thing sets its value. The slider also follows a finger that moves. */
function game() {
  let state, down
  const inside = (x, y, [l, t, w, h]) => x >= l && x < l + w && y >= t && y < t + h
  return {
    back: () => { state = { open: false, tab: 0, sound: 5, at: [0, 0] }; down = false },
    pointer(id, nx, ny, width, height, press) {
      const x = nx * width, y = ny * height
      if (press && !down) {
        if (inside(x, y, [40, 40, 60, 48])) state.open = true
        for (let i = 0; i < 4; i++) if (inside(x, y, [200 + i * 30, 40, 30, 50])) state.tab = i
      }
      if (press && inside(x, y, [100, 200, 200, 50])) state.sound = Math.floor((x - 100) / 20)
      state.at = [x + 0.5, y + 0.5]
      down = press
    },
    step() {},
    snapshot: () => ({ state: structuredClone(state) }),
  }
}

test('it measures each button, joins the steps of a slider, and does not join small buttons side by side', () => {
  const found = controls(game(), [400, 300], [{ tick: 7, bytes: null }])
  const near = (a, b) => Math.abs(a - b) <= 2
  const one = (x, y) => found.filter((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)
  const [button] = one(70, 60), [slider, ...rest] = one(150, 225)
  assert.ok(near(button.w, 60) && near(button.h, 48), JSON.stringify(button))
  assert.ok(near(slider.w, 200) && near(slider.h, 50) && !rest.length, JSON.stringify([slider, rest]))
  const tabs = found.filter((b) => /tab/.test(b.effect))
  assert.equal(tabs.length, 3) // The first tab is on already, so a tap on it has no effect.
  assert.ok(tabs.every((b) => near(b.w, 30) && b.w < FINGER), JSON.stringify(tabs))
})
