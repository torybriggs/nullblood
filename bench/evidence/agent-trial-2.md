# Agent trial 2: Spire

A new agent made a small 3D game from the guide for agents of that day. The game is `games/spire`.

## Times

Start: 22:49:17 MST, 2026-12-27.

| Step | Time from start |
| --- | --- |
| First build that passes the check and shows a picture | 4 min 54 s |
| Finished game, captures and clip | 21 min to the clip (23:10:07) |

## Failed builds and runs

1. Syntax error. I wrote `if let .Some(l) = lamp`. Blood uses `if lamp is .Some(l)`.
2. Three type errors in one check. A range loop gave `u64` where the function wanted `u32`. I changed a field through an `is` binding, which is a copy. `Vec.remove` raises `std.NotFound`, and I did not handle it.
3. Unbound name. My edit put the use of a value before its `let`. This was my error.
4. `lose.play` failed. I put `expect` lines between actions. They are checked only at the end.

5. The first merge had a conflict in `site/games.json`. `main` changed during the trial.

One capture also waited more than 5 minutes for the GPU lock. Other sessions held it.

## Reads outside the two permitted documents

| What I looked for | Where | The line that would prevent it |
| --- | --- | --- |
| Sky, sun, fog, lamps, exposure, bloom | `engine/r3d/scene.blood` | Gap 1 |
| Material and camera fields | `engine/r3d/material.blood` | Gap 2 |
| `box`, `sphere`, `cylinder` arguments | `engine/r3d/mesh.blood` | Gap 3 |
| Random numbers for the picture | list of `engine/feel` | Gap 4 |
| Audio names | `blood map --sig` and the audio README | Gap 5 |
| Device names | `docs/devices.md` (linked) | None. The link is enough. |
| Site entry and clip | `site/games.json`, `tools/clip` | Gap 7 |

## Gaps and the text to add to the guide for agents of that day

1. Light and sky. Add to "Start in 3D":
   > `s.sun` has `to`, `color`, `power` (6), `width` (more is softer) and `reach`. `s.sky = ichor.r3d.Sky { gradient: true, top, horizon, ground, stars, clouds, ambient }`. `s.fog = ichor.r3d.Fog { density, falloff, base, color }`. `s.lights.push(ichor.r3d.Light { at, color, power, range })`. `s.exposure` and `s.bloom` are numbers. All can change in each frame.
2. Material and instance. Add:
   > `Material` has `color`, `second`, `mottle`, `metal`, `rough`, `glow` (above 4 it blooms), `finish` (`.Stone .Concrete .Metal .Brushed .Wood .Sand .Tiles .Soil`), `size` and `relief`. `Instance` has `at`, `turn`, `scale`, `material`, `tint` and `data` (`data.x` multiplies the glow).
3. Shapes and groups. Add:
   > `box(w, h, d, bevel)`, `sphere(r, sides)`, `cylinder(r, h, top, bevel, sides)`. Make a group in `open` with the largest count you need. Use a scale of zero to hide an instance. `s.group(mesh, list, ichor.r3d.STANDARD, false)` casts no shadow.
4. Chance in the picture. Add:
   > For a fixed random number in `draw`, use `let r = ichor.feel.Rand.at(seed, n.to_u64(), 0)` and then `r.unit()`.
5. Sound. Add:
   > `ichor.audio.bell(ichor.audio.pentatonic(step), force, shine)` is a note. `thud()` is a soft hit. See `docs/audio/README.md`.
6. Camera and sky. Add:
   > You see the sky only if the camera pitch down is less than half of `fov`. Below the horizon, the sky shows `ground`.
7. Gallery. Add a section:
   > Add `{ "id", "name", "verb", "pitch" }` to `demos` in `site/games.json`. Run `tools/clip <game> <video> <start second>` to make the silent clip and the poster.
8. Tests. Change "Add final checks" to:
   > `expect` lines are checked one time, after the last action. Use one script for each end state.
9. GPU lock. Add to "Play":
   > A capture can wait many minutes when other agents measure. Use `--headless` for rules work. Start captures early.
10. End card. Add to "Use the shared title, hint and end card":
    > The card shows "TAP TO PLAY AGAIN". Do not repeat it in `note`.
11. Blood traps. Add to `docs/blood-cookbook.md`:
    > Use `if x is .Some(v)`, not `if let`. `v` is a copy. `Vec.remove` can fail: use `?? value`. A range `0..22` can be `u64`: use a typed `const` for the end.

## Ease

Score: 8 of 10. The 2D and 3D starts, the play scripts and the tests worked at the first try. The end card, title and hint needed no source. The 3D light and material fields are not in the document. That is the largest loss of time. The GPU queue is the largest delay.

## Picture changes after captures

1. The sky was not visible, the stone was too noisy and the gold was pale. I changed the camera and the materials.
2. The sky colour was flat and the far stones were too large. I made the camera level out with height and made the stones smaller.
3. I added cloud banks and a low sun.
4. The sun was white and too large, and the sunrise was mauve. I made the sun orange and the sunrise warmer. I reduced the haze.

## Not verified

- No test on the phone. No speed measurement.
- Nobody heard the sound.
- No adversarial review by a second model.
- Touch was checked only with scripted taps in the harness.
