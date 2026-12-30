# Pause, settings and menus

Contents: the pause of a game in three steps, the look, what the player gets, a menu of your own, easier rules, the debug menu, tests, limits.

Each game of the gallery has the same pause: resume, start again, settings, how to play, back to the gallery. The engine owns it. While it
is open the World has no tick, so the rules do not know about it, and a recording stays valid.

## The pause in three steps

1. Say when the player can pause, and how a new run starts. The `tick` of your end card can call `again` too.

```blood sim
    fn asks(w: World) -> nullblood.Asks { nullblood.Asks { pause: if w.score > 0 && w.ended == 0 { .Play } else { .Title } } }
    fn again(mut w: World) { w = World { seed: w.seed + 1, best: w.best } }
```

`.Play` is a run. `.Title` is a title or an end card: there is no run to resume, and the menu has the picture quality, because a new quality loads
the page again. `.Never` is for a bench, a film and a match of two devices.

2. Give your look and your words. Name only controls that the game reads: many games do not read a gamepad.

```blood items
const MENU: nullblood.ui.Look = nullblood.ui.Look { light: nullblood.r2d.Color.hex(0x58d8cc), mark: .Bar, round: 0.2, weight: 0.13 }

priv fn how() -> nullblood.ui.Help {
    nullblood.ui.Help { goal: "Find the key and leave.", touch: "Left thumb: walk.\nRight thumb: look.", keys: "W A S D: walk. Mouse: look." }
}
```

3. Draw it last in the HUD. It clears the HUD for itself, so do not hide your own words. A `cover` comes before it.

```blood draw
    p.c.begin(g, nullblood.r2d.Camera {})
    p.c.hud()
    p.c.wordmark("HOP", 1.0)
    g.pause.draw(mut p.c, MENU, how())
    p.c.end(mut g)
```

A 3D game draws its scene first and ends with `p.c.end_over(mut g)`. In a 2D game that call shows the HUD with no world behind it.

The button is in the left top corner, 48 by 48 points inside the safe area. Keep your score out of it: start at `c.safe[3] + nullblood.ui.CORNER`.

## The look

| Field | What |
| --- | --- |
| `ink`, `paper`, `light`, `dark` | the words, the dark behind them, the light, and the words on a plate of light |
| `mark` | the light on the row: `.Lamp`, `.Bar`, `.Line` or `.Plate` |
| `round` | 0 is a square corner, 1 is a full round |
| `weight`, `track`, `slim`, `size`, `caps` | the letters. Use those of your title. 0.84 is a good `size` for `caps` |

Look at it on `phone`, `phone-land` and `desktop`. The places of the rows are fixed: 44 points or more, and near the thumb on a tall page.

The sound of the menu is `View.menu`. Without it the menu sounds like wood: `nullblood.ui.hear(said, mut audio, .Glass)` selects another material.

## What the player gets

- P opens the pause and M turns the sound off, in each game. Does your game need these two letters? `Asks { letters: false }` gives both to it. Escape and the button of the sound stay.
- Open: the button, Escape, P, Start on a gamepad, and a page that goes away. At a title only the button, Escape and Back open it.
- Move: arrows, WASD, the cross, the left stick, a finger or the mouse. A held direction repeats. Escape, Backspace or B goes back.
- The settings stay on the device: `nullblood.Settings` in `skills/nullblood/references/save.md`. The engine applies the sound. Your picture must multiply
  each shake, flash and sway by `gpu.motion`.
- The game goes on when the finger is up. The page can take a finger away: then no row acts.
- Music goes down to 40% and loops stop. The words of the menu are in the language of `Canvas.speak`. The words of `how` are yours.

## A menu of your own

`nullblood.ui.List` is the model for your own rows: the light, the keys, the drag and the repeat. Keep one in the World. It takes the rows of this
tick and tells what the player did.

```blood tick
    let rows: [nullblood.ui.Row; 2] = [.Button, .Slider { at: w.score, of: 10 }]
    let page = nullblood.ui.Page.of(input.screen.width, input.screen.height, input.screen.safe, 2)
    let list = nullblood.ui.List {}
    match list.tick(input, rows, page) {
        .Press { .. } => w.t = 0
        .Set { to, .. } => w.score = to
        _ => {}
    }
```

A game with its own pause keeps `pause: .Never`. It needs a row "Back to the gallery": `asks` gives `leave: true` when the player selects it.

To open another game of the site, `asks` gives `open: "heartstitch"`, the name of its folder. The save is written first. If the site does not have that game, the
player comes to the gallery. Give it only after a press, and not in a state that the save brings back.

## Begin again and lose the save

A game with a long save needs a way back to the start. `Asks { fresh: .Walk }` puts the row "New walk" in the pause and at the title. It asks one time: "Your
old walk is lost. Sure?". The first answer is "Back", and "yes" counts only after half a second. It also changes "Start again" to "Back to the last fire", so give the two different work:

- `again` goes back to the last safe place, and nothing is lost.
- `fn fresh(mut w: World)` makes the World of a first visit. Make a full new one (`World.open(w.seed)`), and then keep only the options (`gentle`), the `tick`,
  the `events` and `w.clock.fresh()`. Then no old value stays by mistake. The settings of the player stay by themselves.

At the title give `.Never` when there is no save. `games/slumberfell/world.blood` has an example, and its test compares the save with one of a first visit.
Your game needs another word than "walk"? Add a value to `nullblood.ui.Fresh`, and its words in all languages to `engine/r2d/menu_words.blood`.

## Easier rules

`Asks { easy: .Some(w.gentle) }` puts the row "Easier" in the settings. The menu calls `fn ease(mut w: World, on: bool)` for each change. Keep the
value in the World and in `saves`, because it changes the rules: a recording must give the same run.

## The debug menu

Each game has it with no code: levels and sliders for the picture, times, views, the clock, and all knobs of `Sim.knobs`. It is there only
when debug is on: `?debug` in the link turns it on, and the device keeps that for all games. `?debug=0` turns it off. F1 or the key below Escape opens it. With
a gamepad or on a phone, open the pause and select "Debug". L and R change the page. A game with no pause has a small button in the left top corner.

A row shows only what the game has: a scene with no fog has no row "Fog". The rows below "After reload" count when the game loads
again: press "Reload now", and the player comes back to the same place. A gold dot marks a value that is not the one of the level, and "Reset" gives the level
again. Hold "Hold to compare with …" to see the picture of the level. The button at the top lets the World run while the menu is open.

Your game can add places and acts, one row for each call:

```blood sim
    fn debug(mut w: World, mut p: nullblood.debug.Panel) {
        if p.act("100 points") { w.score += 100 }
        p.title("The hero")
        p.slider("Speed", mut w.speed, 0.0, 10.0)
    }
```

- `p.switch("No damage", mut w.safe)` needs a field in the World. The rules must read it.
- A jump puts the hero at a place and starts the camera again there. Use the functions of the game that do this after a fall.
- Each change of the World marks the run: nothing of it is saved, and the state has `"debug":{"dirty":true,…}`. The save from before stays whole.
- `fn spot(mut w: World, mut s: nullblood.Save)` keeps the place of the hero over "Reload now": the same calls as in `saves`, for the place and the view only.
- `Panel` is in the World part of the code, so do not read `gpu` there. The values of the picture never change the World.

For a script: `--query debug=on=1` gives the menu to `tools/shot`, and `--query "debug=bloom=2;shadows=0.5"` sets values. No tool reads
the values that a person saved.

## Tests

In a play script `1 Escape` opens it, and `1 tap 24,24px` is the button. While it is open, the state starts with
`"menu":{"sheet":"main","row":0,…}`, and the state of the World stands.

## Cost

The download of a 2D game grows by about 17 kB (gzip), and by about 48 kB more for the debug menu. The memory of a tick: none. Knell on `phone`, quality 1, scale 2, Apple M3 Max,
Chrome, 4 rounds, median of one frame: shut 0.52 ms against 0.51 ms without the kit, open 0.57 ms against 0.49 ms.

## Limits

An old recording that taps the corner, or that has Escape, now opens the pause. A new row (`easy`, `fresh`) moves the rows after it, so a recording that uses the menu of an older version can press another row. A match of two devices has no pause.
