---
name: nullblood
description: Makes, ports, changes, tests and ships browser games with Nullblood, the 2D and 3D game engine in Blood in this repository. Use it for each task in games/ - a new game, a port of a game, a change of rules, picture, sound, input or speed, a fault in a run - and before you write a .blood file or a WGSL shader.
---

# Make games with Nullblood

Blood and Nullblood are not in your training data. A name or a syntax that you expect is a guess. Look it up:

- `tools/api <word> [word]` gives each public name of the engine and of `math` that has all these words, with its signature, comment and defaults.
- `head -20 tools/<name>` tells what a tool does and its options. Most also have `--help`, but some start their work at once.
- The table in `AGENTS.md`, "Read before you write", names the page for each task.

## Set up

`tools/setup` installs what is missing: LLVM, the correct version of Blood, and the packages of the tools. Run it once in a new checkout.
If it stops, it says what the person must install. On Linux that includes LLVM: it prints the command, which needs sudo. Then run `tools/setup` again.

Did the person ask only for the setup? Then show them that it works, and ask what they want:

1. Run `tools/start gilt` as a background job. It builds a game, opens it in their browser and prints the address. It does not end by itself. A second word is the port, and `NO_OPEN=1` before the command opens no window.
2. Give them the address, and say that Gilt is one of the games in `games/`.
3. Ask: "What game do you want to make?" Wait for the answer before you make one.

## How a game is built

A game is a folder in `games/` with two types:

- `World` has the rules. `tick` runs 60 times a second and gets the input. All that can change the next tick is in `World`.
  The same seed and the same input give the same run, so each fault can be repeated.
- `Picture` has the drawing and the sound. It reads `World` and the compiler stops it from a change. `draw` runs at the rate of the
  display. `hear` runs after each tick. Particles, shake and springs are in `Picture`.

You see the game through play scripts and captures. A script holds input for a number of ticks. A capture shows an exact tick.

## Start a game

Choose the rules before you write code: one core mechanic and one or two that support it, with `skills/second-nature/mechanics.md`.
If the player earns, buys or keeps something from round to round, plan that too: `skills/second-nature/loops.md`.

`tools/new` copies a starter. It has a title, a score, an end card, a restart, sound, a bot test and two play scripts:

```sh
tools/new hop             # or: tools/new hop 3d
tools/check && tools/test hop --shots 0,30 --device phone
```

It makes the folder `games/hop` and changes no other file. The gallery shows the game after you give it a card (`references/ship.md`, step 5).
The person can watch: `tools/start hop` opens the game, and the page follows each change of the code.

The name has lowercase letters and digits only. The start is good when the last line says `OK` and the picture shows the game.

## The loop

1. Write the rules first, and a play script that proves them. `tools/play <game> --headless --script FILE` needs no GPU.
   `tools/check` gives the errors of the code.
2. Run `tools/test <game> --shots <tick> --device phone`. It builds, tests, plays and takes the picture. Continue only after `OK`.
   This picture has no input, so it shows the title. For the play use `tools/play <game> --script FILE --shots 300 --sheet .build/look.png`.
3. Open the picture `.build/<game>/shot.png` (`shot-<tick>.png` for more than one tick) and look at it. Write down the worst thing that you see, then repair that thing. The tests cannot see a dark,
   empty or ugly picture. Look also at `--device desktop`.
4. Commit, if the person you work for lets you. Then take the next change.

Keep all of the game in its own folder. Then a newer engine merges with no conflict: `docs/own-game.md` has the steps, and the files that are shared.

To work on one moment, stay in it: `tools/session` steps, draws, goes back and tries again in one open run, and `reload` brings your changed
code to the same tick (`references/test-and-debug.md`).

A fault that you do not understand after one try: use `tools/play --explain`, `--until` and `--against`
(`references/test-and-debug.md`). They name the tick and the fields that changed.

## A game is ready when each line is true

- [ ] A new player sees the goal in 5 seconds, in the first view of `phone`. The hero is large and light against its background.
- [ ] It can be played with one thumb only, or its title says that it needs two. It can be played with keys. Each button has 44 CSS px or more. Each text has 12 CSS px or more
  and a clear background. `tools/screen <game>` measures it.
- [ ] A bot wins, and its run is a play script. A blind player (constant input, random taps) does not get the best medal.
- [ ] A play script covers the win, the loss and a second round after each one. `tools/hunt <game>` finds no fault with random input.
- [ ] You looked at captures of the title, the play, the largest moment and the end, on `phone`, `phone-large-land` and `desktop`.
- [ ] The pause opens with the button and with Escape, its look is the look of the game, and "how to play" is true (`references/menu.md`).
- [ ] A new screen size in play keeps the picture good: the same tick of a script looks right on `phone` and on `phone-large-land`. For a change
  in the middle of a run: `tools/session screen phone-large-land`, then `look`.
- [ ] `nullblood.no_alloc` passes for a tick, and you know the time of the heaviest moment (`references/performance.md`).
- [ ] You did the review of `skills/second-nature/SKILL.md` and answered its questions with proof.
- [ ] A model that did not write the game reviewed it, and a new agent played it from still pictures (`references/guide-the-player.md`). You repaired its findings or wrote them down.
  If you work alone and cannot start another model, this line stays open: say so in your report. Your own review does not close it.
- [ ] `tools/check` and `tools/test <game>` pass, and `references/ship.md` is done.
- [ ] Your report says what you did not verify. You cannot hear the sound or feel the touch. A person must do that.

## Traps that cost agents the most time

- **A shader fault is invisible to `tools/check` and to the tests in Blood.** Only a browser compiles WGSL: a capture, `--shots` or a golden picture. After a shader change capture
  `--quality 1` and `--quality 2`: they are different shaders.
- **`tools/shot` takes the 3D quality from the device**: 1 for a phone profile, 2 for `desktop`. A picture can be good in one only.
- **A picture that is black** has no error. Look first at the camera, then at the winding of your own triangles, then at the light.
- **The rules cannot read files.** `assets/` is for the picture. Data for the rules is Blood code (`references/assets.md`).
- **A result of the GPU or a file must not go into `World`.** Its frame changes from run to run.
- **`expect` runs one time, at the last tick of the run.** Use one script for each end state. A `--shots` tick after the end of the script makes the
  run longer, and `--at`, `--until` and `--against` skip the `expect` lines.
- **`move` is a reserved word** in Blood and in WGSL.
- **Run `tools/check` and `blood test` one after the other** in one worktree. The second one stops the first with `superseded`.
- **The GPU and the processor are shared.** A capture, a build and a test can each wait some minutes for other agents: `tools/cpu --list` and `tools/gpu --list` show the line.
  Use `--headless` for the rules, take captures in groups (`--shots 0,60,300`), and write the next part of the code while you wait.
- **`web/` and `dist/` are generated.** Edit `games/<name>/`.
