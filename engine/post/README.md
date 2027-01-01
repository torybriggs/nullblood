# Shared screen passes

Create a Post for each stable HDR view. Supply linear color in a filterable 2D texture with TEXTURE_BINDING. A smaller input scales to the canvas. Call run once after the last scene pass. Draw the HUD after it, with the canvas load operation set to load.

```blood
let post = nullblood.post.Post.create(mut gpu, hdr)
post.resize(mut gpu, new_hdr)
post.run(mut gpu, nullblood.post.Settings { bloom: 0.16, exposure: 1.0 })
```

Call resize only on a size or source change. The caller owns the input. The output is the sRGB canvas view. Set agx to false for display-linear content. This keeps RGB peaks through 0.8 unchanged before grading. Higher peaks approach white. Set bloom to zero to skip its passes. High and ultra use four levels. Low and medium skip bloom unless phone_bloom is true or the game calls `Post.widen`. Keep that switch off until the phone measures below 0.4 ms. Frame sets the grain seed. A fade of one gives black.

Build with `tools/build labpost`. Use seed 4 for the lake. N switches grain on. At tick 50, compare the soft shoulder (B, G and T), the grade (B) and the default bloom. Use `tools/gpu node games/labpost/measure.mjs 2` for 1440p or `tools/gpu node games/labpost/measure.mjs 1 KeyQ` for the quarter-size variant on Chrome. GPU intervals can overlap. Do not add raw pass durations.

## Screen effects

`post.choose(mut gpu, [nullblood.post.CRT, nullblood.post.own(CODE)])` makes a second pipeline for the last pass, with these effects and the one of the game. `post.show_effects(mut gpu, Effects { crt: 1.0 })` before `run` uses it for one frame. `effects.blood` has the calls and the values, and `effects_code.blood` has the WGSL. The guide is `skills/nullblood/references/screen-effects.md`. Rules for a change:

- All effects are in the one last pass. An effect moves the place of a read or changes a color. It gets no image of its own.
- Only `choose`, `show_effects` and the calls of an effect reach their code and their text. `prepare` and `draw` only look if this frame has effects. So a game without them pays 0.2 KB, packed.
- An effect is a value, and its text has parts. A line `//~name` starts a part. `FRAME` in `effects_code.blood` is the last pass with a gap for each name, and the lines `//~` in `grade.blood` cut `FINISH` for it.
- `choose` names no effect, so the linker leaves out those that the game does not give. Never match on all effects there.
- Keep `std.text.split`, `contains` and `upper` out of `choose`: they brought about 23 KB of code into each game with an effect, before gzip. Only `own` uses `contains`.
- `Calm` lets three flashes show in one second, and no more. An effect that makes the picture light or dark goes through it.
- The bit of an effect gives its place in the order. Another effect is not there by itself: do not read its names.
- A type of texture is bound only if the code reads it: Safari compiles each type again.
- `tools/clear` changes the text `if (c.part.z > 0)` of the shader. Keep it.

`node games/labtincture/sheets.mjs` draws one sheet for each effect, always at the same ticks.

## The edge filter

`Settings.smooth` softens the edges of a picture with one sample. A line of one pixel has two edges and no side, so it has a rule of its own: near each of its steps it gives a part of its color to the next pixel, and that pixel takes the same part. The line keeps its strength. The filter mixes two pixels in the values of the screen. In the values of the light, half of a bright wall is still white, and a dark line before it disappears.

If the source is smaller than the canvas, call `post.smooth_first(mut gpu, hdr, width, height, settings)` before each `prepare`. The filter then runs in the small picture, before the enlargement. `Scene` and `Eye` do this. It keeps one more HDR image of that size. `node tools/harness/edges-test.mjs --look` compares lines of 1, 2 and 3 pixels with a picture of 9 samples.

## GTAO

Create `nullblood.post.Ao.create(mut gpu, depth, normal, width, height)`. Call `ao.resize` with the same inputs on a size change. Use depth32float with infinite reversed Z and signed octahedral view normals in rg16float. Dimensions are the scene dimensions. Set `ao.radius` in meters. After the prepass, call `ao.run(mut gpu, camera)`. Use `nullblood.post.Camera { near, tan_half_y, jitter_x, jitter_y, cut }` with the current projection offset in UV. Multiply indirect diffuse by the red channel of `ao.view` with a linear clamp sampler. The filter runs at half size. Setting `ao.enabled = false` clears the output to white. Skip the object entirely without a prepass.

Use A to switch AO at the lake. Tap the left third for AO, the middle for bloom or the right for a cut.

## TAA

Create `nullblood.post.Taa.create(mut gpu, hdr, depth, motion, width, height)`. Call `taa.resize` with the same arguments when inputs change. Use unjittered current UV minus unjittered previous UV in rg16float. Pass the signed UV offset from `nullblood.post.jitter(frame, width, height)` to Camera. Add (2x, −2y) times clip.w to clip.xy in the prepass and scene. Stop the jitter when disabled.

Call `taa.run(mut gpu, camera)` after opaque and transparent shading. Pass `taa.view` to Post. RGB is scene-linear. Alpha stores reverse depth. Call `taa.reset()` or set `camera.cut` on a cut. Motion without valid depth uses color clipping only. Reprojection cannot disambiguate transparent layers.

To keep uploads before passes, use `prepare(mut gpu, camera)` then `draw(mut gpu)` for Ao and Taa in place of run. For Post use `prepare(mut gpu, settings)` then `draw(mut gpu, settings)` with the same settings. Use separate objects for different views.

J switches TAA. `tools/gpu --share node games/labpost/history.mjs` compares the cut and resize with a fresh history. The test saves the moving fence with and without TAA.

## Height fog and reflections

In an r3d scene at high or ultra quality, set the fog density and sun direction. Set `scene.shafts` to 0.15 for night or 0.6 for dawn. Each half-size pixel takes 16 shadow samples. The scene shader applies height fog even with shafts off.

Set `scene.reflections` between zero and one. The shader replaces part of the sky reflection with the light at a depth hit. A miss, a screen edge or roughness above 0.56 keeps the sky. A hidden object cannot give a hit. Use TAA for both effects.

Use seed 2 in labpost. F switches fog, S switches shafts, R switches reflections. Run `tools/gpu --share node games/labpost/temple.mjs` to compare the same camera at tick 60. Use `LAB_SEED=2 tools/gpu node games/labpost/measure.mjs 2` for pass times.

## GPU frustum culling

Use the Culler only for opaque meshes. The GPU can change their order. Supply a frame buffer with six matrices in r3d order. Supply 80 bytes per instance with three affine rows first. Scale, rotation and translation are valid. Shear can exceed the sphere bound.

1. Call `Culler.create(mut g, capacity, batches, views)` and `rebind(mut g, frame, [models])`. Use one view for the camera or add up to three cascades. Supply all rotating buffers in order.
2. Call `prepare(mut g, batches)` with disjoint instance ranges. Count gaps in capacity. Give each batch its local radius about the origin. Each 128 candidates or part thereof takes one workgroup. Use at most 65,535 groups per view.
3. Call `run(mut g, slot)` before drawing. For each batch bind mesh vertices at slot 0 and bind the index buffer. Call `draw(mut g, view, batch)`. Slot 1 supplies a uint32 instance ID with stride 4 and step mode instance. Use the ID to fetch the model. The indirect command keeps firstInstance at zero.
4. Rebind after a buffer change. To increase capacity, destroy the culler and make another one.

Use seed 3 in labpost. C switches to direct draws. V reads the two counts once. Run `tools/gpu node games/labpost/grid.mjs` to compare pixels. Append `direct` or `indirect` for a timing run. Both paths move and upload all 100,000 cubes each frame.

### Grid result

At tick 60 the two batches kept 17,219 and 595 cubes. The direct and indirect PNG files match. See [the six runs](../../bench/evidence/post-grid.jsonl). Each array gives p50, p95 and p99 in ms. Chrome 159 on M3 Max ran 120 warm frames then 600 samples at 1280×720. Median of three runs per path follows.

| Mode | CPU p50 | GPU p50 | Serial p99 |
|---|---:|---:|---:|
| Direct | 0.730 | 1.085 | 4.19 |
| Indirect | 0.730 | 0.355 | 3.25 |

The frustum label took 0.028 ms at p50. The low visible fraction helps this test. Small scenes can keep direct draws. This is a lab test with two draws. Use the scoreboard for the standard S4 scene.

## Temporal upscale

Use the normal TAA interface. Supply the actual input size to both Taa and jitter. When both input dimensions are smaller than the canvas, the output and its history use canvas dimensions. The shader takes a cubic sample around the jittered input, clips it to local bounds and reprojects at output resolution. Pixels close to a current sample take less history. A cut uses bilinear sampling for one frame. Call resize when the scale or canvas changes.

In labpost seed 2, L, U and P select 50%, 67% and 77% per axis. Repeat to return to native size. J disables jitter and history. Run `tools/gpu --share node games/labpost/upscale.mjs` to compare tick 60 at 1280×720. RMS is the root mean square error in the three 8-bit color channels against the native TAA frame. This measures a single moving view. It cannot measure flicker.

| Scale | Bilinear | Temporal |
|---|---:|---:|
| 50% | 4.71 | 3.78 |
| 67% | 4.40 | 3.59 |
| 77% | 3.98 | 3.39 |

The tool writes a picture of each. Smaller inputs lose detail in the reflection. For timings run `LAB_SEED=2 tools/gpu node games/labpost/measure.mjs 2` with and without KeyU. Set UHD=1 for 4K or PHONE=1 for the inner landscape profile at scale 2. Both use the Mac GPU.

Chrome 159 on M3 Max, quality 2, 61 samples after 12 warm frames. At 3840×2160 the GPU median for the complete scene was 5.614 ms at native size and 3.496 ms at 67%. The resolve labels took 1.466 and 1.372 ms. At 2560×1440 and 67% the total was 1.677 ms with 0.563 ms for the resolve. These are single runs.

## Light in fog

Use `Volume.create` with the frame shader and FogInputs from the 3D scene. Keep the inputs current after resize. Call prepare before drawing and draw between the opaque pass and TAA. The 48 slices use quadratic spacing along the view. Each column covers 16 by 16 pixels. The shader integrates sunlight with cascade shadows and point or spot lights with distance attenuation. Only the sun casts shadows in this grid. The surface shader keeps the base fog color and extinction. Use zero sun gain in the grid when a separate shaft pass supplies it.

On seed 2, I switches the volume. S turns off separate shafts so the grid takes the sun. Compare with `tools/gpu --share node games/labpost/compare.mjs mist`. Time with `LAB_SEED=2 tools/gpu node games/labpost/measure.mjs 2 KeyI KeyS`. M3 Max at 1440p gave 0.046 ms for the mist label and 2.037 ms for the frame, medians of 61 samples. Label times show the advance of the latest GPU end. Some work overlaps other passes.

## Lens effects

Use `Lens.create(mut gpu, taa, depth, motion)` and resize after a change of inputs. Give prepare the same camera as TAA and an Optics value. Give draw the same Optics after TAA. The lens changes the resolved RGB after the copy to history. A cut cancels motion for that frame. Each pass can run alone. The pair shares one intermediate image and one shader entry. Zero shutter and radius skip all work.

Use D for depth of field and M for motion blur in seed 2. K moves the camera fast. Run `tools/gpu --share node games/labpost/compare.mjs focus motion`. Run `LAB_SEED=2 tools/gpu node games/labpost/measure.mjs 2 KeyM KeyK KeyD KeyI` for timing. At 1440p on M3 Max, motion took 0.306 ms and focus 0.558 ms by label, medians of 61 samples. The focus filter uses a 24-point disk and limits the radius to 12 pixels. Motion uses 11 taps over at most 32 pixels. Neither filter reconstructs hidden surfaces.

## Auto exposure

Use `Meter.create(mut gpu, hdr, post)`. Rebind with resize when the source or Post changes. Prepare with elapsed seconds and the camera cut flag. Draw once after Post.prepare and after the HDR image is ready. Then call Post.draw. Skip Meter.draw to use manual exposure. Mark the next frame as a cut after a long pause.

A 64-bin log histogram uses 4096 samples. It excludes black and trims the outer 5% at each end. Gain moves faster into bright light and stays between 1/8 and 8. This meter sees the full frame. A large bright area can still darken a subject.

Use E on seed 2. Run `tools/gpu --share node games/labpost/compare.mjs exposure` for the pair. Run `LAB_SEED=2 tools/gpu node games/labpost/measure.mjs 2 KeyI KeyE` for timing. M3 Max at 1440p gave 0.045 ms for exposure, median of 61 samples.

## Screen-space diffuse light

Use Bounce with the same inputs as Volume plus the view normals. Prepare the reach in meters and a gain. Draw before TAA and fog. Each quarter-size pixel tests 16 points and estimates their solid angles. A depth filter suppresses isolated bright samples. This approximation uses the shaded color as a tint. It misses hidden surfaces and can leak through thin walls.

Use H on seed 2. Run `tools/gpu --share node games/labpost/compare.mjs bounce`. Time with `LAB_SEED=2 tools/gpu node games/labpost/measure.mjs 2 KeyH KeyR KeyF KeyS`. At 1440p on M3 Max, the half-size prototype took 1.837 ms. Quarter size with the filter took 0.692 ms. The complete frame took 2.340 ms. Values are medians of 61 samples. Keep it off by default.

## Cloud layer

Create `Clouds` for a fixed camera at sea level. Call `run` with time in seconds and coverage from zero to one. Pass `view` to Post. Call `resize` before the next draw if the canvas changes. The first cloudy frame fills a 96 × 48 × 96 volume with periodic noise. High uses half width and height, 36 steps and three checks toward the sun. Low and medium use one third of each dimension, 16 steps and one check. A spatial filter weights nearby rays by cloud depth. The sky has no history. Wind moves the density field.

Use O on seed 5. Compare with `tools/gpu --share node games/labpost/compare.mjs clouds`. Set coverage to zero for a clear sky. The filter can soften small clouds. This pass supplies a fixed view. It does not follow a 3D camera or cast shadows on the land.

## Ocean surface

Pass `Clouds.view` to `Ocean.create` and `Ocean.view` to Post. Resize them in that order. Call `Ocean.prepare` with time in seconds before drawing. Draw the sky, the water and then Post. Pass false to the ocean draw to show the sky alone.

The camera stays 2.1 m above the surface. Four waves move a 180 × 104 grid. Distant waves affect the normal more than the height. The shader filters nine slopes by pixel size. It blends five sky samples with the water color and a sun highlight. The water does not reflect scene geometry. There is no shore or underwater camera.

Use W on seed 5. Run `tools/gpu --share node games/labpost/compare.mjs ocean`. In Chrome on M3 Max run `LAB_SEED=5 tools/gpu node games/labpost/measure.mjs 2` or `PHONE=1 LAB_SEED=5 tools/gpu node games/labpost/measure.mjs 1`. The table shows medians of 61 frames after 12 warm frames. It excludes the initial noise pass. A label measures the advance of the latest GPU end time. Both runs used the Mac GPU.

| View | Cloud ms | Water ms | Frame ms |
|---|---:|---:|---:|
| High 2560 × 1440 | 1.657 | 0.176 | 2.059 |
| Medium 1902 × 1074 | 0.572 | 0.355 | 1.150 |
