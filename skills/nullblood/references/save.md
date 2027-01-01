# Saves and settings

Contents: keep a value, the settings of the player, what a save must survive, test it, the contract of the host.

## Keep a value

Name each value that stays until the next visit, one time, in `saves`. The engine reads it before the first picture and writes it after a
change. There is no call to save and no flag.

```blood sim
fn saves(mut w: World, mut s: nullblood.Save) {
    s.count("best", mut w.best)                             // u32. Optional: the lowest and the highest value
}
```

| Call | Value |
| --- | --- |
| `s.count(name, mut x, lo, hi)` | `u32`: a score, a level, a time in ticks |
| `s.number(name, mut x, lo, hi)` | `f64` |
| `s.switch(name, mut x)` | `bool`: an option of your game |
| `s.counts(name, mut list, lo, hi)`, `s.numbers(..)` | `Vec<u32>`, `Vec<f64>`: a ghost, a row of times. One wrong number, and the full list stays as it was |
| `if s.version("edition", level.edition) { .. }` | True if the text is from this version of a level or of the rules. Else the values inside keep their start |
| `s.within("reef")` | The next names are in a group: `reef.time`. `s.within("")` ends it |

- A new round often makes a new `World`. Carry the values that stay, or the new round deletes them: `World { seed, best: w.best }`.
- The player can lose the save and begin at the start: `Asks.fresh` and `Sim.fresh`, in `menu.md`. A game with a long save needs it.
- The best score belongs in `World`, not in `Picture`. At the end of a run, `w.record = nullblood.keep_most(mut w.best, w.score)` keeps the higher score, and `nullblood.keep_least` the shorter time (0: no result yet). Both return true only for a better run. The end card shows the two: `nullblood.r2d.Result { best: nullblood.r2d.points(w.best), record: w.record, .. }`.
- After a change of the World from the debug menu (`menu.md`) nothing is saved until the page starts again.
- A script, a replay and a capture start with no save, so their hashes do not change. To see a picture with a save, use `tools/session open <game> --saved best=9` (`test-and-debug.md`).
- Keep the count of values small. The engine looks at each of them after each step.
- `saves` runs often. A value that changes in it came from a save: `let before = w.level; s.count("level", mut w.level); if w.level != before { w.start() }`.

## The settings of the player

Each game has them, with no code: `nullblood.Settings { music, sound, calm, quality }` and the language. They are in `App.settings`, and the menu of the engine changes them.

| Field | Who applies it |
| --- | --- |
| `music`, `sound`: 0 to 10 | The synth. They multiply your mix (`audio.levels`), so do nothing. `sound` is all that is not music |
| `calm`: less motion | **Your picture.** `gpu.motion` is 1, or 0 for a player who wants less motion |
| `quality`: 0 automatic, 1 low, 2 medium, 3 high, 4 ultra | The page. A new value starts the page again |
| `settings.language()`: a code, `fr` or `zh-Hant`, or empty | Your text. The picture has it as `gpu.language`. The first visit takes it from the browser |

Multiply each motion of the full picture by `gpu.motion`: shake, a kick or a roll of the camera, a flash of the full screen. Keep the motion of the
hero and of small things: they show what happened. `Shake` asks for it: `p.shake.offset2(width, gpu.motion)` and `p.shake.turn3(gpu.motion)`.
The first visit takes `calm` from the device ("Reduce Motion" on an iPhone).

A game whose own rules show or change the settings keeps a copy in `World` and names it: `s.settings(mut w.settings)`. Changes go both ways.

## What a save must survive

- **A new version of the game.** A name that is not in the text keeps the value from `open`. A name that the game does not know is ignored.
  A value outside `lo` and `hi` goes to the nearest one. So add and remove values freely, but never give an old name a new meaning.
- **Damage.** Each line stands alone. A line that is not `name=number` is ignored.
- **A fault in your code.** If the start of a game fails with its save, the page tries one start without it. If that works, the save moves to
  `nullblood/<game>.refused` and the player starts new. Only a trap of the game counts: a lost GPU or a file that did not come never costs the save.
  Give `lo` and `hi` to each value that is an index: a level, a color, a slot.
- **A device with no more room.** The page tells the player one time that new progress can be lost, and the game goes on. It tries again every
  5 s, and when the player leaves. How large a save can be: `large-worlds.md`.

## Test it

In a test: `let text = nullblood.saved(mut a)`, then `nullblood.restore(mut b, text)` with a new `World`. Add a text from the last version of your game,
and `games/afterglow/world_tests.blood` has examples.

In a browser: play, load the page again and look at the best score. In the console, `localStorage['nullblood/<game>']` is the text. `?seed`, `?tune`, `?paused`, `?record`, `?rewind`
and `?duel` start without it. `nullblood.reset()` stops the save for that page.

## The contract of the host

The browser and the native program do the same. The text is UTF-8, one line for each value, `name=number\n`. The host treats it as one block, with one
file or one storage key for each game.

1. Read the text. Open the game. Call `nullblood_recall(game, text)` one time before the first draw. With no text there is no call.
   If this start fails, start again without it. If that works, move the text to a second name.
2. In play call `nullblood_keep(game)` in each frame, but write at most 4 times a second. If a write fails, keep the text and try again. Call it too when the program ends or goes to the background. It replies with the new text, or with nothing.
   Write a file under a second name first, then rename it.
3. `settings.quality` counts when the game opens. If a new text has another value, open the game again.
4. If the text has no line `settings.calm` and the system asks for less motion, put `settings.calm=1\n` before the text for `nullblood_recall`.
   If it has no line `settings.language`, put `settings.language=fr\n` before it, with the language of the system: 8 letters at most.
