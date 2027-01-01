# Make a game fast, and measure it

Contents: the budget, the rules for ticks, the rules for the picture, how to measure, the first load, the time of a type check, what the numbers do not show.

## The budget

60 pictures a second on the phone: 16.7 ms for all. Aim for 6 ms or less of processor and 8 ms or less of GPU at the heaviest moment, because
a warm phone is slower. Find the heaviest moment first: the most enemies, the largest explosion, the end card over the play. Measure there, not at the title.

## Rules for the tick

- Ask for no memory in a tick. `Vec.with_capacity` in `open`, then `clear` and `push`. Prove it with `nullblood.no_alloc`.
- The picture has the same rule. A list that you make in each picture, and `Vec.new()` that then grows, ask again and again. Keep the list in
  the struct: `let line = std.mem.take(mut heap.line)`, `line.clear()`, use it, and put it back. It costs a request only when it grows.
- `node tools/harness/heap.mjs <game>` plays a built game for one minute with no browser, and says how many frames ask and for how much.
  `tools/test` runs it for the games in its `STEADY` list.
- For thousands of things keep one list for each field, and give the loop slices: `fn go(mut x: [f32], v: [f32], dt: f32)`. The same loop over
  `w.swarm.x[i]` was 6 times slower. Plain loops over slices become SIMD by themselves.
- Neighbors: put the things in a grid of cells. Do not compare each with each other above some hundred.
- `let c = cells[i]` copies a large struct. Use `cells[i].field`.
- A string in a tick costs memory. Make text in the picture: `c.number(...)` uses none.
- More, with numbers: `docs/research/performance.md`.

## Rules for the picture

- Draw near and opaque things first, and the sky last. The GPU then skips what is hidden. A `Scene` does this for its groups in the order in which you
  make them.
- One group for all copies of a mesh. `s.mesh_levels([near, far])` gives less detail far away.
- Count before you guess: `tools/mesh <game> --at 600 --script FILE` prints the draw calls and the triangles of that moment, and `--without 'grass|trees'` counts without these.
  It leaves out the shadow maps and the glass. For one model alone: `tools/model`.
- Large clear layers are the most expensive thing on a phone: smoke, glow and fog cards that cover the screen. Use few and small ones.
- A small `range` for lamps, a small `reach` for the sun.
- `Scene.open_plain` for a style with no reflections and no contact shadows. In Safari a scene always has 1 sample. See `shaders.md`.
- 2D: `solid: true` on large opaque shapes. `ridge` for hills. `crowd` for sprites.
- The level of the player (low, medium, high, ultra) is `gpu.graphics`. Read the field that says what you want to know, not the number: `gpu.graphics.screen`,
  `.lamp_shadows`, `.photo_size`. `tools/api Graphics` lists them, and says which one needs a new start. A number of your own game is a table:
  `gpu.graphics.pick([30000, 56000, 600000, 600000])`. Low and medium are for the phone, so put new cost in the third and fourth value only.
- To find what a part costs on a real phone, open the game with `?debug` and move its slider: `menu.md`, "The debug menu". A record of such a visit has the values in `debug`, so do not compare its times with a normal visit.
- Nothing expensive only at the end of a level: a burst, a zoom out and a card at one time made two games stutter.

## What one part costs

Milliseconds more for one part, at 1338 x 1486, on an Apple M3 Max (2026-12-28, `labcost`, three rounds, GPU alone). The phone has fewer
cores, so its numbers are larger: `/bench/`, "What does each part cost", measures them there. **Not measured on the phone yet.**

| Part | Chrome medium | Chrome high | Safari medium | Safari high |
| --- | --- | --- | --- | --- |
| The plain picture, all of it | 0.51 | 1.81 | 1.16 | 2.35 |
| One lamp / its shadow | 0.04 / 0.15 | 0.08 / 0.18 | 0.27 / 0.39 | 0.13 / 0.20 |
| Two lamps with shadows | 0.31 | 0.48 | 1.21 | 0.57 |
| One spot light with a shadow | 0.09 | 0.15 | 0.39 | 0.18 |
| Water / water with `add_mirror` | 0.15 / 0.33 | 0.85 / 0.64 | 0.69 / 1.11 | 1.18 / 0.74 |
| A second camera: small map / split screen / 640 x 360 screen on a wall | 0.04 / 0 / 0.11 | 0.12 / -0.34 / 0.11 | 0.23 / 0 / 0.41 | 0.18 / -0.53 / 0.20 |
| One full layer: simple smoke / leaves with holes / a solid sheet | 0.03 / 0.02 / 0 | 0.04 / 0.07 / 0 | 0.05 / 0.27 / 0 | 0.05 / 0.08 / 0 |

- Leaves with holes at low and medium draw two times: first only their depth, then the light of what shows. In Safari eight full layers cost 1.2 ms more than none. With one draw it was 8.6 ms.
- Water at high reads the screen for its reflections. A mirror draws the scene again, and here it costs less.
- A second camera has no TAA and no screen passes, so a split screen at high costs less than one full picture.

## Measure

**Measure a 3D game in WebKit first, at the real size of its scene.** Chrome does not run the pixel shader for each sample, so it does not show
this cost: 2.5 ms in Chrome was 40 ms in WebKit (Slumberfell, `docs/research/performance.md`). `withSafari` in `tools/lib/safari.mjs` opens WebKit. The canvas is not the scene: at
medium a scene with 4 samples draws 1.25 pixels for each CSS pixel, and a scene with 1 sample draws the full canvas, up to 1920 x 1200. Read the size from
the `createTexture` calls of the page.

A time is valid only when the GPU is alone: `tools/gpu <command>`, for one minute or less. It waits until no capture runs or waits, so it can wait for minutes. With `--quiet` no new processor job starts
beside it, for 3 minutes or less, and then not again for 5 minutes. The next one waits for that time and for the end of a merge proof: a full `tools/budget` does this by itself. `tools/budget` (ms and shimmer of each view) and `tools/clear` (shimmer) know only Slumberfell: copy the idea for a large game. Say with each number: the machine, the browser, the quality, the size of the
3D picture and the number of runs.

```sh
tools/score <game> --runs 1                                      # quick: processor, GPU, memory
tools/score <game>                                               # three runs, median, written to bench/results/
tools/gpu node tools/harness/budget.mjs <game> --devices phone-large --moments 2     # the 3D phone level. Its header explains a variant
```

`tools/score` gives a new game no input, so it measures the title. `budget.mjs` knows only the games in its `MOMENTS` table. For your own heavy moment write a
script that stays in it, build, and give the script to the same meter:

```sh
tools/gpu node tools/harness/measure.mjs '{"game":"hop","play":"games/hop/plays/heavy.play","seed":1,"width":382,"height":580,"scale":2,"quality":1}'
```

It plays about 1,300 frames one after the other, so the script needs 1,500 ticks or more. A later moment needs a knob that starts there, for example the last level:
write `knobs` in `World` (`docs/feel.md`) and add `"tune":{"level":3}` to the line above. `gpuPassMs` has the GPU time of each pass.

Two numbers for memory, and they are not the same:

- `memory` in `nullblood.perf()` and in a phone report is the size of the wasm memory. It never goes down. After the start it must stay the same: when it
  grows again and again, the game keeps more and more. One step can be one large moment.
- `heapAskedBytes` is the sum of all requests since the start. It never goes down, also when the game gives all of it back. Its growth is work
  for the allocator, not a loss. An old report calls it `heapBytes`.

To compare two versions:

0. The new code must not change the picture? Then compare the commands for the GPU first: `tools/cpu node tools/harness/commands.mjs <game> <old game.wasm>`. It
   needs no GPU and loads no files. If each word is the same at all levels, and the files are the same, the picture and its GPU work are the same too.
1. Keep the old build: `cp -R dist/<game> dist/<game>-before`. (Remove it after: the gallery check finds it.)
2. Measure both in one hold of the GPU, in turn: A, B, A, B. The GPU clock moves, so two separate runs are not comparable.
3. The same build measured two times gives the noise. It can be 0.5 ms or more for a heavy scene. A smaller difference is no result.
4. Look at both pictures. A faster build that lost a shadow is not faster.

Change one thing, measure, keep it or take it back. To find the expensive part, take parts away one at a time.

- **Your own loop of pictures must wait for the GPU.** The host draws one picture in each frame of the browser, so a normal game does not need this. A page or a script
  that calls `nullblood.draw()` in a loop does: use `await nullblood.idle()` after each 16 pictures. A loop with no wait sent 3,751 pictures, and a modern
  iPhone took the graphics device away.
- **The Mac does not predict the phone.** Safari on the Mac is nearer to it than Chrome. Only a phone gives phone numbers: `/bench/` on the address of `tools/serve`, and
  `tools/phone` prints its results. Ask the person with the phone to run it, and say what to press.
- **A slow place in a visit on the phone:** `tools/phone --replay` plays the newest visit again on the Mac, tick by tick, and gives the time of each pass and the place each 10 s.
  In a row of `device.jsonl`, `gpuMs` is one frame only. Use `gpuMeanMs`. What the records have: [docs/devices.md](../../../docs/devices.md#what-the-phone-sends-and-how-to-play-a-visit-again).
- `nullblood.perf()` in the console of a page gives the times of the last frames and `renderScale`, the size to which the engine lowered the 3D picture.
  `?pace=0` stops that.
- A game that runs at 60 with 3 ms of GPU time and a game with 12 ms look the same. Read the times, not the frame rate.
- **A median cannot see one slow picture.** Heartstitch has a good median and one long frame at each new backdrop. So count the work of each frame, not only its time: requests for memory (`heap.mjs`), new pipelines, uploads, draws. Look at the longest frame too.
- One late frame at a tap is from Safari itself ([docs/devices.md](../../../docs/devices.md#the-test-page)).

## The first load

Safari compiles the shaders at the first visit. `tools/gpu tools/load <game>` measures it, and `--each` gives the time of each pipeline.
`--play` also plays 20 s of real frames with an empty shader cache, and then again: it shows the stops of a first visit, which a normal play hides.

- In Safari the host compiles the pipelines of the start in 4 workers, and it makes one empty draw with each, because Safari makes the machine code at the first draw. This is automatic. Make all pipelines of the first picture in `open`, so that the workers get them.
- Few pipelines, and few textures in each. A shader of a `Scene` with many looks costs more than two small ones.
- The page waits only for the pipelines of the first picture. So the title uses few looks. `s.prepare()` at the start of play waits for the others,
  so that no frame stops later.
- The browser compiles in another process. So let `open` make the pipelines, call `gpu.need(pipeline)` for those of the first picture, and make slow
  meshes in the first `draw`. Both then run at the same time. `games/slumberfell/land.blood` does it: `Land.build` makes the giant.
- Chrome starts each function in a slow form, and a call that runs already never changes to the fast one. So put the inner work of a long loop that runs one time
  in a function that the loop calls many times, with `@inline(never)`. Else the compiler can join the two. For `Reducer.reduce` in `engine/r3d/dense_build.blood` this took 0.5 s off a start of 1.7 s.
- The page shows a still until then: `tools/still <game>` makes it. Do it again when the first picture changes.
- A frame time is correct only after `await nullblood.settled`.

Times of the start, and what each step takes: `docs/research/performance.md`.

## A large constant table makes a debug test slow

In a dev build of Blood 0.0.30 (`tools/test --debug`, and `blood test` without `--release`), each `TABLE[i]`, `TABLE[i].x` and `TABLE.len()` on a `const TABLE: [Row; 128]` copies the whole table first, if a row has a `str`. A table of numbers only is fast. A release build does not copy,
also not in WASM. So a player never pays for it, but a test does: a loop that reads two
fields of `TABLE[i]`, over 128 rows of 64 bytes, took about 160 µs, and 1.5 µs with the first form below.

- For a loop: `for row in TABLE`. If you need the number, put `let table = TABLE` before the loop, then use `table[i]` and `table.len()`. Both copy one time.
- For one row: `let row = TABLE[i]` one time, then `row.x` and `row.y`. For a search, keep the ids in a small table of their own.
- For a table that each tick reads, `match i { 0 => FIRST, _ => SECOND }` copies only one row.

A table below about 1 kB is not worth a change. No game in this repository reads a larger one with an index.

## The time of a type check

Use `tools/check` or `blood check .`: after a small edit they check only what changed. To check one package many times, run `blood check .` one time first, on the same store (the same `--db`, or none). Without it, Blood 0.0.30 checks the full package again when you take a constant out of it; a later version can be different.
