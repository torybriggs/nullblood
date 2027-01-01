# Test a game and find a fault

Contents: play scripts, look at a run, check the phone screen, hunt for faults, bots, tests in Blood, find the tick of a fault, the sound, two builds, a fault of a person, picture tests.

`tools/play --help` and `tools/shot --help` have all options. Add `--built` when the last build is good.
On a Linux computer with no graphics card, Chrome draws with the processor: a large 3D picture takes about one minute, and `tools/test` skips the tests in real time and says so.

## Play scripts

One instruction on a line, or `;` between them. A number of ticks, then what is held in these ticks. 60 ticks are one second.

```
# games/hop/plays/win.play
60 idle
1 jump                      # an action by its name
30 right+jump               # keys: left right up down space, or a code (KeyA)
45 move=-0.5                # an axis
1 tap .5,.8                 # fractions of the screen from the top left, or 120,200px
40 drag .2,.7 .4,.6+hold .9,.8     # two fingers
20 :door                    # a name that the game makes at run time
device phone            # the screen of this script, on any line. Without it: desktop. Sizes: docs/devices.md
expect score == 5
expect player.y > 10
```

- There are three gestures. `tap` and `hold` take one place. `drag` takes two places and 2 ticks or more. `hold` without a place is an error.
  A gesture is a finger. With `mouse` at its end it is the mouse: `1 tap .5,.8 mouse`.
- **Each line lifts the finger, but not a key.** A key or a name that is in two lines, one directly after the other, stays down: one long press. For two presses put a line between them:
  `2 jump; 4 idle; 2 jump`.
- The next line is a new touch, also at the same place. So a script cannot show one finger that changes direction in one touch. Test that
  in Blood with `controls.pointer` (below).
- A script for touch controls names its phone screen with `device`, because the places of the buttons depend on the size. An option `--device` wins.
- `tools/prove` runs all scripts of all games, and `tools/merge` runs it before each merge. A script that fails keeps the branch away from `main`.
- Each `expect` runs one time, after the last instruction. For each end state write one script.
- `tools/test <game>` runs each file in `games/<game>/plays/`. The checks use seed 1. It also saves and restores the run in the middle, for seeds 1 and 2:
  a different end means that something outside of `World` changed the rules.
- An unknown name stops the script with an error. The names come from the text of `input.action("...")` and `input.axis("...")` in the source. Put `:` before
  a name that is not there as text.
- `--size 500x400` is another page than those of `--device`. A recording keeps it.
- `jump`, `space`, `left`, `right`, `up`, `down`, `enter`, `esc` and `shift` also send their key.

## Look at a run

```sh
tools/play hop --headless --script FILE                                             # no GPU, a second or less. The game must have a `Picture`
tools/play hop --script FILE --shots every:30 --sheet .build/look.png --device phone   # many pictures in one image
tools/play hop --script FILE --video .build/run.mp4                                 # motion
tools/play hop --headless --script FILE --tune jump=12,speed=3                      # other values of knobs (`docs/feel.md`), from the first tick
tools/play hop --script FILE --shots 60 --state .build/run.json --compare           # Chrome and Node give the same run
```

`tools/play` prints the state at the end. The states of all `--shots` are in `.build/<game>/state.json`, or in the file of `--state`.
A run with pictures can hold the GPU for 180 s. That is about 2,000 pictures of a 3D game, so take more in parts: `--shots 0-1800:2`, then `--shots 1802-3600:2`.
The run itself takes time too: with a large scene or a long video, use a smaller `--size` or a shorter script. A video is
960 pixels wide: `--video-width 1920` with `--size 1920x1080` gives a large one. How many triangles and draw calls a moment has: `tools/mesh hop --at 600 --script FILE`.

Open the sheet and look. A sheet shows the order of things. One picture at full size shows faults of the drawing.

## Check the phone screen

```sh
tools/screen hop --built                                              # the start and each stored script, on the four phone screens
tools/screen hop --built --devices phone --play FILE --shots 60,600   # one screen, two moments. `--all` lists the good texts and buttons too
```

It measures all text that the canvas draws, and it finds each area that a finger can press, also one that nobody drew. A line is a fault:

- `FAULT ... 9.3 px`: text needs 12 px or more. Use `canvas.unit()` for the size, not a part of the width.
- `FAULT ... contrast 2.8`: text needs 4.5 to what is around it, or 3 from 24 px. Put `canvas.ink_band` or a dark panel behind it, or give it a dark `outline`.
- `FAULT ... cut by the screen`: make the line shorter, or measure it with `canvas.text_size`.
- `SMALL ... a button of 30 x 44 px`: a button needs 44 px in each direction. The area of the touch can be larger than the picture of the button.

The marked pictures are in `.build/<game>/screen-*.png`. Look at them. A tool does not know that a text is only decoration, and a place where a finger steers
can look like small buttons. It does not see text in the DOM or in a texture.

## Hunt for faults

```sh
tools/hunt hop --built                                       # random keys, names, taps and drags for 120,000 ticks. No GPU
tools/hunt hop --built --rule 'lives >= 0' --rule 'x < 100'  # and these rules are always true
tools/hunt hop --built --from .build/win.play                 # start from moments along this script, not from the stored plays
tools/hunt hop --built --tune jump=8,10,12                   # no search: each stored script with each value of a knob
```

It starts from the first tick and from moments along the stored plays. It keeps each new kind of state, and goes on from there. So it comes deeper into a game than
random keys, and a full play of your bot takes it to the end of the game. A fault is a trap, a number that is not finite, a rule that breaks, a second run that is different,
a state that no input changes for 20 s, or a player who is caught. It writes the shortest script that it finds to `.build/<game>/hunt-1.play`.

**Caught** means that the player moves but cannot come away. Nine walks of 60 s with random input start from the place, and all of them stay in 1/5 of the way that walks from other moments make.
The tool reads the place from `x` (and `y`, `z`, `room`) at the top of the state, so give your state the place of the player there. A room that you close on purpose, such as a
boss room, is caught too: look, and decide. The search does not come to a deep corner by itself: it missed one in Heartstitch in 400 tries. So for each new place with walls, write a
script that ends there and give it with `--from`: its end is always a start. If no simple script comes there, write a test that puts the player there, as `games/slumberfell/stuck_tests.blood` does.

Repair the fault, then move the script to `games/<game>/plays/`: it stays a test. Rules that you keep go to
`games/<game>/rules.txt`, one on each line. No fault means that this search found none. It does not say that the game is good or that a person can win.

## Bots

A bot proves that a way to win exists, and it writes a play script for you:

```sh
tools/bot hop 'Pilot {}' --seed 1 --out games/hop/plays/win.play       # then add the `expect` lines
```

`skills/nullblood/assets/game2d/world_tests.blood` has a small `Pilot`. A bot can read all of `World`, so you must keep it fair:
let it use only what a player sees, and let it decide each 200 ms, not each tick. `tools/bot` records keys and names, no pointers. For a game with
touch only, write a small search in the folder of the game: `open` and `play` of `tools/harness/hunt.mjs` run lines of a script, `game.copy()` and `game.back(at)` go back to a
moment. Try some gestures, keep the best one, and print the lines as a play script. Make a second bot that
is blind: a fixed rhythm or constant input. If it wins gold, the medal has no value.

**A bot has no hands.** It presses in the tick in which it decides, and a person needs 200 to 280 ms. `nullblood.Hands.of(move bot, seed)` puts the hands of a person around your bot:
each press comes 12 to 17 ticks late and lasts 4 ticks or more, and one of 20 goes wrong. It comes later still, or two times. A touch comes 14 ticks late, and its place is exact:
a real thumb is less exact. The same seed gives the same hands.

```sh
tools/bot hop 'Pilot {}' --hands 1        # does it still win? Try some seeds of the hands
```

- It wins with the seeds 1 to 5: a person has the time to win.
- It loses: a person sees a danger before it comes, so let the bot look 14 ticks ahead too. Does it still lose? Then the warning is too short.
- A press comes in the game and nothing happens: the rule lost it. A jump that a person presses just before the ground must count (`skills/second-nature/SKILL.md`).

A bot that knows the way never does the strange thing. One of our trial games passed all its tests and had these five faults. Ask each question of your game, and write a test for each "I do not know":

- **An enemy, in each of its moods:** what if the hero touches it, or flies through it? An owl that listened or slept could catch nobody.
- **The press that starts a round:** does the hero get it too? With the thumb still down after "play again" the bat flew, but it did not call.
- **A thing that is locked:** what does a press on it do? A locked level started a different one, because the press went on to "start".
- **Two of the same act, one directly after the other:** does the second get the answer of the first? Keep the answer with its act, not in one `bool` of the world.
- **What the title teaches:** does it show the act of the finger, or a thing that happens by itself?

## Tests in Blood

Files with the name `*_tests.blood` in the folder of the game. They run without a GPU and see the private parts of the game.

**Use `tools/test <game>` for the usual work, and `tools/test <game> --debug` to look for a fault.** The first one runs these tests in release mode, as a player gets the game.
The tests of our largest game then need 33 s after a small change, and 240 s with `--debug` (one run each, M3 Max). `blood test` alone is the debug mode too: add `--release`.
The limit for each test is 60 s, and 120 s with `--debug`: then it fails with `timed out`. For a slow computer or a long bot test, give your own limit in ms: `BLOOD_TEST_TIMEOUT_MS=180000 tools/test <game>`.

In Blood 0.0.26 both modes find the same faults, on the same lines: an index outside of a list, a number that gets too large, a division by zero, a false `assert`, too much memory (`max_heap_allocs`).
The numbers of a game are the same too. Only `--debug` gives the output of `dbg` and the names in the backtrace, and only there is a `@budget(max_buffer_copies: ...)` exact: release mode can miss a copy.

```blood items
priv struct Runner {}
impl nullblood.Bot<World> for Runner {
    fn input(mut _bot: Self, w: World, _tick: u32, mut controls: nullblood.Input) { controls.signal("move", if w.x < 3.0 { 1.0 } else { 0.0 }) }
    fn done(_bot: Self, w: World) -> bool { w.x >= 3.0 }
}

test "the runner comes to the door" {
    let w = World.open(1)
    let bot = Runner {}
    assert nullblood.solve(mut w, mut bot, 600)
}

test "the runner comes to the door with the hands of a person" {
    for seed in 1..=5u32 {
        let (w, bot) = (World.open(1), nullblood.Hands.of(move Runner {}, seed))
        assert nullblood.solve(mut w, mut bot, 600)
    }
}

test "120 random keys do not leave the room" {
    let keys: [nullblood.Key; 3] = [.Unbound, .ArrowLeft, .ArrowRight]
    assert nullblood.counterexample<World>(1, keys, 120, { w => w.x.abs() < 50.0 }) is .None     // or a short list of keys that fails. One seed is one try
}
```

To test one touch control on each screen, use a test in Blood. A test calls `tick` and then `end_tick`:

```blood items
/// A thumb goes from one place to a second place in `ticks` ticks, and goes up. The places are parts of the screen.
fn thumb(mut w: World, mut controls: nullblood.Input, size: [f32; 2], from: [f32; 2], to: [f32; 2], ticks: u32) {
    for t in 0..=ticks {
        let part = t.to_f32() / ticks.to_f32()
        controls.pointer(1, from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part, size[0], size[1], t < ticks)
        nullblood.Sim.tick(mut w, controls)
        controls.end_tick()                                      // without it each tick is a new press
    }
}

test "a thumb leaves no contact on the two screens" {
    let screens: [[f32; 2]; 2] = [[382.0, 580.0], [951.0, 537.0]]
    for size in screens {
        let w = World.open(1)
        let controls = nullblood.Input.new()
        thumb(mut w, mut controls, size, [0.2, 0.7], [0.4, 0.7], 30)
        assert controls.pointers.is_empty()                      // in your game: assert what the thumb did
    }
}
```

A bot that presses at the end card starts a new run, and `solve` can then say "won" after a loss. Let `done` be true at each end of a run,
and assert the result after `solve`: `assert w.lives == 3`.

For proof about all orders of keys in a small puzzle, `nullblood.shortest_path` looks at all states (`games/spin/bot_tests.blood`). `nullblood.no_alloc(mut world, mut controls, 120)` proves that a tick asks for no memory:
bring the world to its heaviest moment first.

## Stay in one run: step, look, go back, try again

A session keeps one run open between your commands. So you play the hard place ten times, and not the way to it.

```sh
tools/session open hop --device phone        # builds and starts. `--saved best=9` gives it a save, `--built` does not build
tools/session do '40 right; 1 jump; 20 right'    # the lines of a play script, from now on. `changed` tells what they did
tools/session look                               # draws now, and prints the path of the picture. Open it
tools/session back 21                            # 21 ticks back, or `to 240`. What came after it is gone
tools/session do '300 right' --until 'lives < 3' # stops at the first tick where this is true
tools/session screen phone-large-land              # a new size in play: the same run on another size
tools/session tune speed=1.2                     # a knob of the game (`docs/feel.md`)
tools/session reload                             # builds your changed code, runs the same inputs, stops at the same tick
tools/session save .build/hop.json               # the run, for `tools/play hop --replay .build/hop.json`
tools/session close
```

- `state player.x` prints one field, `state` prints all. Each answer has the tick and the hash, so the same tick after `back` proves that nothing else changed.
- `tools/session open --report ID` starts where a person sent a report. Then go back and play it in another way.
- `reload` tells in `changed` what the new code makes different at this tick. A change of the rules can make the old inputs end somewhere else: that is correct.
- Only `look` needs the GPU, and it shares it. The other commands take less than 0.1 s of processor time.
- A session has no sound and no test. A thing that must stay true goes in a play script.

### A page that follows the code

```sh
tools/serve 5230 --live                          # or another free port
```

Open `/hop/?live`. When a file of the game, the engine or the host changes, the server builds the game. The page then runs the same inputs with the
new code and is at the same tick again. A fault of the build is a text on the page, and the game goes on.
Such a page starts with an empty save and writes none. Sound comes back at the first touch. A person can hold the phone while you change a number.
Web only: the Mac app has no live page and no flag button.

## Find the tick of a fault

```sh
tools/play hop --script FILE --until 'lives < 3' --explain       # the first tick where this is true: state, input, picture
tools/play hop --script FILE --at 812 --explain                  # one tick, the fields that changed, the last input
```

Each works with `--headless`. A condition has the form of an `expect`; put `;` between two that must both be true.

1. Say what is wrong as a condition on the state. If the state has no field for it, add one to `World`.
2. Run `--until`. Read the fields that changed in that tick, and find the line that writes them.
3. Put the script in `plays/` with an `expect`. It fails now. Repair, and it passes.

A fault in the picture only: the state is correct and the capture is wrong. Then look at `draw`, not at `tick`.

## Check the sound without a speaker

```sh
tools/listen --game hop --play '60 idle; 1 jump; 120 idle' --out .build/hop-sound.wav     # also writes .build/hop-sound.png
```

It gives a WAV, a picture of the frequencies and the loudness. Compare two events in the picture: a higher sound has its light parts higher.
It proves that a sound plays and how loud it is. Only a person can say that it is good. More: `docs/audio/README.md`.

## Compare two builds

```sh
cp dist/hop/game.wasm .build/old.wasm                            # before the change
tools/play hop --script FILE --against .build/old.wasm --explain # the first tick where the rules differ, or `same`
```

Use it for each change that must not change the rules: a faster loop, a new picture, a cleanup.
A new field in the state is a difference at tick 0. Then compare the last states of the two builds instead, without the new field.

## A fault that a person saw

On a page of `tools/serve` each game has a flag button beside the sound button. It appears when nobody touches the game for 4 s. A tap stops the
game and asks for a note. The report has the note, the picture, the state, the save, the screen, and all inputs from the start of the page.

```sh
tools/reports                                # the list, newest first
tools/reports show                           # the newest one: note, state, device, picture. Look at the picture first
tools/reports play --before 120 --picture    # runs the same game to 2 seconds before the report, and draws it
tools/reports play --now                     # the same inputs with your repaired build
tools/session open --report ID               # continues from the report
```

- `play` uses the code that the player had, so it is exact: `"same": true`. With `--now` a repaired rule gives another state, and that is correct.
- `--at TICK` and `--before TICKS` go to an earlier tick. Look for the first tick where the state is wrong.
- A game that stopped with an error stops again at the same place, with the same words.
- A run above 100,000 events (about half an hour with a finger that never rests) has no replay: `"exact": false`.
- `tools/reports drop ID` deletes a report after the repair.

Other ways:

- The person says that something flickers: `tools/flicker GAME --script ... --shots 90-101` finds the places, and `--recording FILE.mp4 --from 3.5` finds them in
  a recording of their screen. The causes and repairs: `draw-3d.md`, "The picture flickers while the camera moves".
- `?rewind=1` on the page of a game: drag the drop on the gold line to go back in time, and play from there.
- `?debug` on the page of a game gives it a debug menu: F1, or "Debug" in the pause. It has sliders for the picture, the frame times, a free camera, one tick
  at a time, and the knobs of the game. Your game needs no code for it: `menu.md`, "The debug menu".
- `?record`, then `copy(JSON.stringify(nullblood.log()))` in the console, gives a file for `tools/play hop --replay FILE`.
- `?stats=1` shows the frame rate, `?quality=0` to `3` sets the level, `?seed=7` sets the seed.
- `?tune=level=3,speed=6.5` sets knobs of the game (`fn knobs`) before the first `draw`, so a link can open one place of the game. `Sim.open` and
  `View.open` have run by then with the usual values: build the place in `draw` or in `tick`. Such a page has an empty save, and a recording keeps the values.
  A match (`?duel`) ignores them.
- `tools/play hop --script FILE --record .build/log.json` makes the same kind of file from a script. `--native` runs it as native Blood.

The hash of a run has the seed, the input and the text of `state`. A field that is not in `state` can hide a difference.

## Test in the engine of Safari, and the memory of the Mac

```js
import { withSafari } from './lib/safari.mjs' // For a file in tools/.
const title = await withSafari(async ({ open, run, size }) => {
  await size(951, 640)
  await open('http://127.0.0.1:5230/hop/')
  return run('await window.ready; return document.title') // An async function body. Its result comes back as JSON.
})
```

- It opens one page in WebKit with a small program, `tools/lib/webkit.swift`. The page has its own graphics process, and that process ends with it.
- The page has no sound, and its `AudioContext` stays suspended. `withSafari(use, 50, { sound: true })` permits sound. Use it only to measure sound or a
  live game. A page that ends hard with an open sound output leaves it in macOS: 11 of them used four cores of an M3 Max.
- **Never use `safaridriver`.** It uses the graphics process of the Safari of the person at the Mac. A page with WebGPU that closes there
  leaves its buffers there after the test: 270 MB for one start of Gilt. After many tests the full Mac is slow.
- `footprint` and the Activity Monitor do not show this memory. `driver` in `tools/clean --memory` shows it, in GB for the full Mac.
- `tools/clean --memory` also shows our own programs, and it ends those that lost their parent. It never ends a program of a person.
- `tools/cpu` warns when `driver` is above 20: then a test leaves memory in another program. Find that test, and change it to `withSafari`.
  An agent does not close the Safari of a person. It asks first.

## Keep a picture

A picture that must not change: take it at the tick on `desktop`, look at it, and save it as `games/<game>/goldens/<play>-<tick>.png`.
`tools/test` compares it. Use one or two for each game: each change of the art breaks them.
For many states in one file, use a sheet: `<play>-<first>+<step>x<count>.png`. `each-82+240x12.png` has 12 small pictures, at tick 82 and then one each 240 ticks.
To make a picture or a sheet: `node tools/harness/golden.mjs GAME games/GAME/plays/PLAY.play games/GAME/goldens/NAME.png TICK`. It puts the picture in `.build/games/GAME/goldens/`, also after a difference. Look at it, then copy it. Example: `games/labguise`.
