# Input, touch and phone screens

Contents: actions and axes, gamepads, the mouse, rumble, in a play script, limits, controls on the glass, finger or mouse, the phone screens.

## Actions and axes

```blood tick
let left = nullblood.Region { right: 0.5 }
let right = nullblood.Region { left: 0.5 }
let stick = input.stick(left, 50.0)                               // center: the first contact. x right, y down, -1 to 1
let side = input.axis("move", .ArrowLeft, .ArrowRight, stick.x)
let jump = input.action("jump", .Space, right)                    // .held, .pressed, .released
if jump.pressed && w.y == 0.0 { w.speed = 5.0 }
w.x += side * 4.0 * nullblood.DT
let turn = input.drag(right)                                      // CSS px since the last tick
w.yaw += turn.x * 0.006 + input.axis("turn", .KeyQ, .KeyE, input.range("padX")) * 2.5 * nullblood.DT
if input.away() { w.paused = true }                               // the page was hidden
```

- The name of an action or axis is also its word in a play script: `30 jump`, `20 move=-0.5`. Give each control a name.
- A region is a part of the screen, 0 to 1 from the top left. It uses the first contact point, so a finger can leave it. Use
  `nullblood.NO_TOUCH` for no region and `.Unbound` for no key.
- `pressed` is true for one tick. A press during a hit stop is lost, if you do not keep it: `nullblood.feel.Latch` and `Buffer`.
- Two actions on one region both fire. Give a button on the screen its own region, and leave that region out of the others.
- `input.pointers` has each contact: `start`, `previous`, `at` with `x, y` (parts of the screen, 0 to 1) and `px, py` (CSS px). A released contact stays one tick.
  `mouse` is true for the left button of a mouse, and false for a finger or a pen.
- Keys are the names of `KeyboardEvent.code`: `.KeyW`, `.ShiftLeft`, `.Digit1`, `.F1`, `.Slash`, `.Numpad5`. The list: `Key` in `engine/core/input.blood`.
- **M and P belong to the page:** M turns the sound off, and P opens the pause of the engine. A game that uses one of them says so with `Asks { letters: false }`, and then it gets both.
- Do not use Control as a game key in a browser: Control and W together close the page on Windows and Linux.

## Gamepads and the mouse

```blood tick
let (walk, look) = input.sticks()                                 // two Vec2, length 0 to 1. x right, y down. `sticks(true)`: the second pad
w.x += walk.x * 4.0 * nullblood.DT
w.yaw -= look.x * 2.8 * nullblood.DT + input.mouse().x * 0.0024       // CSS px since the last tick
let fire = input.action("fire", .MouseLeft, nullblood.NO_TOUCH)       // needs `asks`, below
let gas = input.range("padRT")                                    // a trigger, 0 to 1
if input.pressed(.PadA) || input.pressed(.Pad2A) || fire.pressed { w.score += 1 }
if input.wheel() >= 1.0 { w.score += 1 }                          // steps, down is positive. A trackpad gives small parts: add them up
w.speed = gas
```

A game that turns the view with the mouse asks for it. The pointer then goes away and has no edge:

```blood sim
fn asks(w: World) -> nullblood.Asks { nullblood.Asks { mouse: !w.paused } } // an optional part of `impl nullblood.Sim for World`
```

- The browser gives the mouse at the next click or key. That click does not reach the game. `mouse: false` gives the mouse back.
- **Escape always takes the mouse back.** The game gets `.Escape` one time in each browser, so pause there.
- With the mouse: `.MouseLeft` is a key, and there is no contact. Without it: the left button is a contact in `input.pointers`, as a finger is.
  `.MouseRight` and `.MouseMiddle` are keys at all times.
- **With mouse and keyboard, the dodge or the dash is on the right button**, at the press, and the strike is on the left one. The left hand has walk, jump and run.
  Never use Ctrl or Alt: Ctrl+W closes the tab, and Alt opens a menu. In Firefox, Shift with the right button opens a menu while the game does not hold the mouse.
- **An iPhone has no such mouse and no wheel.** Keep a drag for the turn and a button on the glass for each act of the wheel.
- The dead zone of a stick is round. A stick that is far up, down, left or right is also `.PadUp`, `.PadDown`, `.PadLeft`, `.PadRight`, as the cross is.
  Use these four for menus. If a game adds the stick and the cross, it must take only one of them.
- The cross alone is `.PadCrossUp`, `.PadCrossDown`, `.PadCrossLeft`, `.PadCrossRight` (second gamepad: `.Pad2CrossUp` and so on). The stick never presses them.
  Use these four when the stick walks and the cross does something else, such as an item for each side. A press of the cross also presses `.PadUp` and the others, so read one of the two sets for each act.

- To show a button of the device that the player used last: `guide-the-player.md`, "Pictures of buttons".

```blood hear
audio.rumble(0.5, 0.8, 0.09)                                      // heavy motor, light motor, seconds
```

It shakes the first gamepad if that was used last, or an Android phone after a touch. An iPhone in the hand does nothing. `games/slumberfell` has the
mouse, the sticks and the shakes (`control.blood`, `voice.blood`).

In a play script: `20 mouseX=-8` moves the mouse 8 px in each of the 20 ticks, `1 wheel=1` is one step, `30 padX=0.5+padRY=-1`, `1 MouseLeft`,
`1 Pad2A`. A bot uses `controls.signal("mouseX", -8.0)`: each call adds to the motion of its tick.

## Controls on the glass

- A button has 44 CSS px or more. `tools/screen <game>` finds each button and measures it. Keep it inside the insets of `canvas.safe`. The page has its own buttons in the top left and the bottom right corner,
  48 px in each direction. They hide in play and return after 4 s with no input, so keep these two corners free.
- Act at the touch down, not at the release.
- A stick that starts where the thumb lands is better than a fixed stick. Draw it under the thumb.
- The play must be possible with one hand on `phone`, or the title says that it needs two.

**A finger or the mouse?** A laptop with a touch screen has both, so do not guess it from the size of the screen. Each contact says what it is. Change when the player takes the other one:

```blood tick
if input.any_pressed() || input.on_mouse(false, []) { w.glass = false } // a key, a click or a held mouse that moves: hide the buttons
if input.newest() is .Some(p) && !p.mouse { w.glass = true }     // a finger: show them
for p in input.pointers {
    if p.mouse && p.held { w.x = p.at.x }                         // the mouse aims at its own place
}
```

- A game that holds the mouse asks for it only without the buttons: `Asks { mouse: !w.glass }`. So a click hides the buttons first, and then the browser gives the mouse.
- A mouse that moves with no button gives no contact, only `input.cursor`. So the buttons go away at the first click, not at the first move.
- A region of `action`, `stick` and `drag` also takes a click. A player with a mouse can use the buttons while they show.
- In a play script a gesture is a finger. With `mouse` at its end it is the mouse: `1 tap .5,.8 mouse`, `40 drag .2,.7 .4,.6 mouse`. In Blood: `controls.pointer(1, x, y, width, height, true, true)`.

A page with a few views has one button for them, at the top beside the corner. It shows an eye and the name of the view. It works with a finger, the mouse and a key.
Examples: `games/labcrowd` and `games/labland`.

```blood tick
let views = nullblood.ui.Switch.of(input.screen.width, input.screen.height)
if views.pressed(input, .Space) { w.score += 1 }                  // the next view. The word in a play script is `:view`
w.yaw += views.drag(input).x * 0.006                              // as `input.drag`, but not for a finger on the button
```

```blood draw
p.c.begin(g, nullblood.r2d.Camera {})
p.c.hud()
let (width, height) = p.c.hud_size()
nullblood.ui.Switch.of(width, height).draw(mut p.c, "OVER THE SQUARE", std.f32.min(w.t.to_f32() * nullblood.DT * 3.0, 1.0)) // it fades in, so a still has no words
p.c.end_over(mut g)                                               // after `Scene.draw`
```

## The screens

Sizes and the traps of the phone: `docs/devices.md`. The profiles of `--device`: `phone` 382 × 580, `phone-land` 594 × 368,
`phone-large` 669 × 743, `phone-large-land` 951 × 537, `desktop` 1920 × 1080.

A rotation or a split screen changes the size during play, and `View.resize` runs. The world continues. So all places and limits are in world units.

**There are two sizes in `Input`. Do not mix them:**

- `input.screen` is the screen now, in CSS px, from the first tick on: `width`, `height`, and `safe` (what a notch or a home bar covers: top, right, bottom, left).
  Use it when a rule plans a layout, such as the columns of an inventory: a player with only a gamepad never gives a contact.
- `input.width` and `input.height` belong to the last contact. **Both are 0 until the first contact or the first move of the mouse**, and after a turn of the phone they are old until the
  next one. Their one use is `camera.world_at` for a contact.

```blood tick
let columns = (std.f32.max(input.screen.width - input.screen.safe[1] - input.screen.safe[3], 0.0) / 72.0).floor().clamp(3.0, 8.0)
if input.pressed(.ArrowDown) { w.score += columns.to_u32() }      // one row down
```

The size can change in each tick. So keep the thing that the player selected, not its column. A test or a bot that gives no screen has 0: then plan the smallest layout, as `clamp` does here.
A test gives one with `nullblood.Input.at(382.0, 580.0)`, and a bot with `nullblood.solve(mut w, mut bot, 3600, nullblood.Screen { width: 382.0, height: 580.0 })`.
A recording and a play script have the screen of their run, so a replay plans the same layout. In a match of two devices only `pad` sees a screen: the one of its own device.
The picture has the same size: `gpu.width / gpu.dpr` and `canvas.hud_size()`.

A game cannot put text on the clipboard: there is no call for it. For your own work the debug menu has "Copy settings" (`menu.md`), and `tools/play` prints the state.
