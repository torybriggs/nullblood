# Architecture

The code is the truth for the contracts: `engine/core/app.blood`, `engine/gfx/gpu.blood`, `host/`.

## Layers

```
games/<name>        Blood: rules, levels, art as code. Depends on engine only.
engine/core         fixed step, input actions, state JSON, saves, bots and play tests
engine/feel         random, knobs, events, buffer, coyote, spring, tween, trauma shake, hit stop, time scale, camera follow
engine/phys         2D and 3D collision, broadphase, character movement
engine/rigid        thousands of 3D boxes and balls: piles, stacks, a thing that breaks
engine/gfx          command writer, GPU handles, render graph, quality levels (`graphics.blood`)
engine/r2d          sprites, shapes, SDF text, 2D light
engine/r3d          scene, mesh builders, materials, shadows, sky, culling
engine/post         screen passes: bloom, TAA, contact shade, grade, clouds, ocean
engine/land, plant  an open land with its sky, and trees, grass and cloth in the wind
engine/act, asset   figures and their motion, and models, clips and pictures from files
engine/draw, model  2D art and 3D objects that code makes
engine/level, data  levels from text with the editor, and tile maps
engine/box2d        the exact numbers of planck.js, for a port
engine/ui, debug    the pause, the settings and lists, and the debug menu
engine/fx           Platelet, the particle system, and the CPU particles
                    (Tincture, the shaders and effects, is in r3d: guise, behind; in r2d: guise; in post: effects)
engine/duel         two players on two devices: prediction and rollback
engine/audio        synth voices and mixer in Blood. A game sends commands to `synth.wasm` in the audio thread
host/               JavaScript: load wasm, decode commands, WebGPU, input events, audio output
tools/              build, test, look, measure, publish. The first lines of each file say what it does
```

## Contracts

1. **Game contract.** A game package has `World` (trait `nullblood.Sim`: open, tick, state) and `Picture` (trait `nullblood.View<World>`: open, draw, resize). `tick` is fixed at 60 Hz and changes simulation state. The compiler stops `draw` from changing it. Presentation effects (shake, particles that do not touch rules) live in draw state. `saves` names the values that stay until the next visit (`skills/nullblood/references/save.md`). A script, a recording, the time machine and a match start with no text, so a run depends only on its seed and inputs.
2. **Determinism.** Same seed and same input log give the same state hash at each step, in Chrome and in Node. No wall clock and no `Math.random` in the simulation.
3. **Command buffer.** Blood writes one compact binary buffer for each frame. The host decodes it with one loop. Per-object work in JavaScript is not permitted: instance data goes in bulk uploads.
4. **Agent contract.** The page has `window.nullblood`: `reset(seed)`, `step(n, input)`, `draw()`, `state()`, `hash()`, `perf()`. `tools/play` runs an input script and gives frames, a contact sheet, the state JSON, and the hash in one command. The same game runs without a GPU in Node for fast tests.
5. **Quality levels.** `low` and `medium` (phone), `high`, `ultra`: `gpu.graphics`. Each optional WebGPU feature has a path without it.

## Old names

Until 2026-12-29 the engine was Ichor (`ichor`), Slumberfell was Wold (`wold`), and Heartstitch was Marrow (`marrow`). `tools/lib/old.mjs` has the table. The old names stay in these places only:

- **Stores and locks of a machine:** `~/.cache/ichor` (builds, a browser for tests), `.git/ichor-merge.*`, `ICHOR_CPU`, `ICHOR_GPU_PID`, `ICHOR_QUIET` and `ICHOR_PROOF`. Worktrees with older tools use the same ones. The locks in `/tmp` have a new name (`lock_path` in `tools/lib/os.sh`). You can delete `~/.cache/ichor`: the tools make it again.
- **Old links.** `/wold/` and `/marrow/` are small pages that go to the new address (`tools/lib/links.mjs`). `/bench/?auto=wold` still starts its plan (`site/bench/main.js`).
- **Old records and builds.** The tools read old visits, reports, logs and copies of `dist/` (`tools/lib/old.mjs`), and `host/wasm.js` runs a build with `ichor_` exports. Stored measurements in `bench/` stay as they were written.
- **Old saves.** The new names start empty. The old keys (`ichor/wold`) stay in a browser that has them, and nothing reads them.
- **The fiction.** The gold blood of the giant is ichor, and one material of Smelt is ichor. They are not the engine.
