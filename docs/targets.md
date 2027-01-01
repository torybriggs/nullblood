# Targets and scoreboard

Date: 2026-12-27. Desktop: M3 Max, Chrome 159, headless WebGPU. Phone: a modern iPhone, Safari 27.3 (`docs/devices.md`).
Raw rival numbers and method: `bench/rivals/`. Targets are goals. Do not quote a target as a result. Nullblood results are in `bench/results/`, not here. No rival was measured on the phone.

## Targets

Times are in ms. "M" = measured on this Mac at 1280×720, DPR 1, two passes. "n/f" = I found no trustworthy number.
Phone cells give "target / stretch" for profile `phone-large-land`, render scale 2.

| Metric (scene) | How measured | Rival, desktop | Nullblood desktop | Stretch | iPhone |
| --- | --- | --- | --- | --- | --- |
| CPU frame p50/p99 (S3, 10k) | `cpuMs`: simulation + encode + submit | three.js 0.188 `Mesh`: 25 / 30–37 (M); `BatchedMesh` p50 1.3 | 4 / 6 | 2 / 3 | p99 ≤ 6 / ≤ 3 (S5) |
| GPU time by pass (S5) | `timestamp-query`, p99 of each pass | n/f | total ≤ 8 | ≤ 4 | ≤ 8 / ≤ 6 |
| Separate moving objects at 60 fps (S3) | largest tested N with `serialMs` p99 ≤ 16.7 (rule 6) | three.js `Mesh`: 1k passes, 10k fails (M); `BatchedMesh` 10k passes: `serialMs` p99 2.0 | 20k | 100k | 10k / 30k |
| Moving instances at 60 fps (S4) | same rule | three.js `InstancedMesh`: 100k passes: `serialMs` p99 8.2–8.4 (M) | 100k at `serialMs` p99 ≤ 10 | 1M | 50k / 200k |
| Sprites at 60 fps (S1) | same rule, moved on the CPU | PixiJS 8.24, `serialMs` p99 (M). `Sprite`: 50k passes (7–8), 200k fails (26–27). `ParticleContainer`: 200k passes (6), 1M fails (18–20). [Vendor claims](https://pixijs.com/blog/particlecontainer-v8): 200k and 1M on M3 | 200k | 500k | 50k / 100k |
| Particles at 60 fps (S2) | same rule | n/f for GPU particles. CPU PixiJS particles are a different test: do not compare | 1M at `serialMs` p99 ≤ 10 | 4M | 200k / 500k |
| Small things in a 2D game (`nullblood.fx.Flat`, scene 4 of `labflat`) | 50,000 things from 200 sources that move, GPU time of the 2D pass and CPU time of a draw, less the empty scene. Download: gzip, the same game with and without one effect | n/f | GPU ≤ 1.0, CPU ≤ 0.2, ≤ 15 KB. Measured: 0.3 to 0.7 in two runs, 0.1, and 18 to 20 KB in the 2D starter. A 2D game without it: 0.2 KB | - | not measured |
| Sprites with a guise (scenes 4 to 9 of `labwear`) | 10,000 sprites of 20 px at 1280 x 720, GPU time of the 2D pass, p50, against the same sprites without one. Download: gzip of a 2D game | n/f | ≤ 1.2 times. Measured (M3 Max, Chrome, two runs): flash 1.0, a guise for each sprite 1.0, outline 1.5 to 2.1, fire 1.7, of 1.0 ms. Download 5.5 KB, and 0.1 to 0.7 KB for a 2D game without it | - | not measured |
| wasm + JS download to first frame, brotli (S0, 3D) | brotli 11 of each code file requested for frame 1 | KB: PixiJS 155, three.js 187, PlayCanvas 232, Babylon.js 322, Phaser 343 (M). Sizes as listed by the source: Unity 6.6 WebGPU [3.83 MB](https://github.com/JohannesDeml/UnityWebGL-LoadingTest); Godot 4.8 [6.49 MB](https://github.com/JohannesDeml/Godot-Web-LoadingTest); Bevy `3d-shapes` [5.2 MB](https://bevy.org/examples-webgpu/3d-rendering/3d-shapes/) (M, full example) | ≤ 150 KB | ≤ 80 KB | same build |
| Transfer on mobile network | [Slow 4G](https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md): 1.6 Mbps, 150 ms RTT | calculated, no RTT: PixiJS 0.8 s, three.js 0.9 s, Unity 19 s, Godot 32 s, Bevy 26 s | - | - | ≤ 0.9 s / ≤ 0.5 s |
| Start to first frame (S0) | navigation start to first GPU-done frame, new profile, median of 5 | not S0: 1k–1M scenes, two passes, localhost: three.js (not minified) 70–520, PixiJS 350–650 (M) | ≤ 300 | ≤ 150 | Slow 4G: ≤ 1.5 s / ≤ 1 s |
| Touch latency (S6) | `event.timeStamp` to GPU-done of the frame that uses it | n/f | - | - | p99 ≤ 25 / ≤ 17 |
| Touch to photon (S6) | 240 fps camera video of finger and screen, ±4 ms | n/f | - | - | ≤ 70 / ≤ 50 |
| Heap allocations per frame (S6, S5) | wasm: allocator bytes. JS: CDP heap sampling | n/f | wasm 0, JS ≤ 1 KB | JS ≤ 256 B | same (desktop proof) |
| Determinism (S6) | same seed + input, 10,000 steps, state hash | n/f | 100 of 100 runs equal | native = wasm = Safari | hash = desktop |
| Headless steps per second (S6) | simulation only, no GPU | n/f | ≥ 6,000 (100× real time) | ≥ 60,000 | - |
| Test suite time | wall time, warm cache | n/f | ≤ 30 s | ≤ 10 s | - |
| Edit to verdict | edit one engine file → build, tests, smoke scoreboard | n/f | ≤ 30 s | ≤ 10 s | - |
| Screenshot time | warm browser, request to PNG | Playwright on rival pages: 16–43 (M) | ≤ 100 | ≤ 40 | - |

On the phone, "at 60 fps" means: at most 1% of frame intervals are above 25 ms.

The paired board (`bench/rivals/`, `tools/score`) adds `ParticleContainer`, `BatchedMesh` and `InstancedMesh` cases. It also shows two downloads: code to first frame, and the total with audio. The 150 KB target is for the first number. The total has no target.

## A 3D game on the phone: how to judge a row

The phone changes the clock of its GPU, so one time in ms is not a pass or a fail. Use the rows of `captures/telemetry/device.jsonl` (`docs/devices.md`).

1. **It holds 60 fps over the full visit:** at most 1% of the frames are above 25 ms. This is the main target.
2. **The work: `scene` divided by `present`**, from `gpuMeanMs`. `present` does almost the same work in each frame, so it shows the clock. Take the median of all rows after 30 s of a visit, and compare
   only rows with the same size of the picture. One row can be far from the median: 6.0 to 11.4 in one visit. The place changes it too, so compare visits with the same way.
   Start value for Slumberfell: **9.4** (visit 3f9007 of 2026-12-29, 1902x1074, 21 rows, half of them from 8.2 to 10.3). Goal: 20% less, 7.5.
3. `scene` in ms stays in the row, and it has no limit.

Measured on a modern iPhone, means of the rows, ms:

| Visit | Place in Slumberfell | Seconds | `scene` | `present` |
| --- | --- | --- | --- | --- |
| 2ced25 | shore of the lake | 20 | 7.3 | 0.67 |
| 2ced25 | the same place, 33 frames | 21 | 10.5 | 1.10 |
| 82fb0f | shrine | 20 | 7.3 | 0.66 |
| 82fb0f | shrine, 131 frames | 24 | 11.0 | 1.16 |
| 3f9007 | valley | 20 | 6.8 | 0.77 |
| 3f9007 | valley | 30 | 10.2 | 0.99 |
| 3f9007 | 21 rows, all places | 40 to 232 | 7.9 to 10.9 | 0.89 to 1.39 |

**Estimated, not proved:** the phone starts with a high GPU clock and lowers it after 10 to 30 s, because the frames still arrive in time. So the first rows of a visit look too good. It is not only Slumberfell: `present` goes up by 25% or more
after 25 s in all 6 long visits of Slumberfell, and in 11 of 13 visits of gilt, labpost, myriad, spire, aurochs, skein, afterglow and heartstitch. In 8 visits of light pages (labfeel, labwalk, claim and others) it does not. Most of these older rows are single frames.

## Agent test support in rivals

- three.js: I found no headless renderer. Its repository runs [Puppeteer screenshot tests](https://github.com/mrdoob/three.js/blob/dev/test/e2e/puppeteer.js).
- Babylon.js: [NullEngine](https://doc.babylonjs.com/setup/support/serverSide) without a GPU. PlayCanvas: [null graphics device](https://github.com/playcanvas/engine/blob/main/src/platform/graphics/null/null-graphics-device.js). Phaser: [`HEADLESS`](https://docs.phaser.io/api-documentation/constant/phaser). PixiJS: I found none.
- Bevy: [headless app](https://github.com/bevyengine/bevy/blob/latest/examples/app/headless.rs) and a [remote protocol](https://docs.rs/bevy/latest/bevy/remote/index.html).
- Godot: [`--headless`, `--fixed-fps`, `--write-movie`](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html). Its web export is [WebGL 2 only](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html).
- Unity: [`-batchmode`, `-nographics`](https://docs.unity3d.com/6000.0/Documentation/Manual/EditorCommandLineArguments.html) and a [test framework](https://docs.unity3d.com/Packages/com.unity.test-framework@1.4/manual/index.html).

Nullblood's edge must be one command that returns state, state hash, screenshot and performance JSON.

## Scenes

All scenes take `seed` and `n`, and use a fixed step of 1/60 s. S1 to S4 run at 1280×720 (equal to the rival runs). S5 runs at 2560×1440.

S0: one lit cube. S1: `n` sprites (16 px, one texture) move and bounce. S2: `n` GPU particles. S3: `n` separate cube entities in a grid, all rotate, one lit material, one sun, no shadow. S4: as S3, with the explicit instance API. S5: 3D showcase with shadows, PBR and post. S6: 2D game with recorded input. S7: a 2D world in which each cell is simulated. S8: an open 3D land with simulated herds. S7 is Smelt and S8 is Aurochs. `physics`: Node wasm benchmark, CPU only, `variant` `2D stack` (`n` 2000) or `3D stack` (`n` 1000), width and height 0.

## Valid measurement

1. Run each GPU job under `tools/gpu`, one case for each lock hold, about 1 minute or less. No other heavy job runs. `gpuExclusive` is true on a GPU sample. It is null on a CPU-only or `dnf` row.
2. The adapter must be WebGPU hardware (`isFallbackAdapter` false). Else the run is invalid.
3. Each case has a time limit of 40 s or less. A case that does not finish gets `"status": "dnf"`.
4. Desktop Chrome starts headless with a new profile and `--disable-frame-rate-limit --disable-gpu-vsync`. This removes the vsync limit. A new profile does not reset the system shader cache, so a first frame is not a true cold start.
5. Warm-up: 120 frames or 3 s. Sample: 600 frames or 6 s, 20 frames minimum. Percentile p is sorted item `floor(p × n)`.
6. `frameMs` = uncapped frame interval. `cpuMs` = main-thread work. `serialMs` = one frame plus `onSubmittedWorkDone`, with no overlap. In headless Chrome, `frameMs` follows `cpuMs` and does not show GPU cost. That part sends frames with no wait. If the GPU is slower than the main thread, Chrome lets about 35 frames collect and then blocks the page. So the p99 of `cpuMs` and `frameMs` contains that wait, and the board names it `queue wait`. S8 shows 44 to 58 ms there, but 2.0 to 3.1 ms with 3 or fewer frames in flight. So desktop "at 60 fps" uses `serialMs` p99 ≤ 16.7. Small loads showed rare p99 spikes near 18 ms; rule 9 removes most of them.
7. GPU pass times use `timestamp-query`. Chrome [rounds them to 100 µs](https://developer.chrome.com/docs/web-platform/webgpu/developer-features). Add `--enable-webgpu-developer-features` to stop this (not verified in headless). Record the timer step.
8. S7 and S8 start with the knob `bench`, which goes to the worst moment. `stepMs` is the simulation part of `cpuMs`. The longest frame is the highest `serialMs.max` of all runs, not the median. `gpuPeakBytes` is the highest total size of the GPU buffers and textures. `race` compares one step with the same rules in the fastest plain JavaScript that we know and in C with WebAssembly SIMD. `rivals` in `bench/scenes/index.mjs` has the files. `js` and `c` must have the digest of the game. For S8 the fastest JavaScript has its own rounding and order, and `bench/herd/equal.mjs` proves equal work. So `s8.js` proves the digest in the 40 warm-up steps, and the table shows `s8_fast.js`. Claim only against the fastest one (`bench/evidence/rivals.md`). C needs the LLVM of Homebrew; without it the table has no C. S8 with 20,000 animals has a rare long frame of 26 to 42 ms. A trace of 4 of them shows where the time goes: the GPU process of Chrome waits 27 to 32 ms in its own page presentation (`SwapBuffers`, `IOSurfaceImageBacking::WaitForCommandsToBeScheduled`). We do not know why Metal is late there. It is not a step of the game, the GPU times or garbage collection (0.9 ms at most). It also occurs at 60 Hz: the page got each of 2,700 frames on time, but 80 pictures were complete more than 16.7 ms after the submit, 45 ms at most. A player can thus see a late picture. We did not check that on a display. An absent game gives a row with `"status": "absent"`, and the set goes on. If S7 or S8 fails, its row shows the fault, and S0 to S6 stay a valid final set.
9. Run 3 times. Report the median. A change smaller than 10% is noise.
10. On the phone, vsync limits the frame rate. Use `cpuMs`, GPU pass times and missed frames. Do not report fps as speed. Record minutes of play, because a warm phone is slower.

## Perf sample from the phone

- What the page sends, and how to play a visit again: `docs/devices.md`.
- The server sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, for [finer timers](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now#security_requirements).

## Scoreboard: schema for one run

One line of JSON for each scene and run. Omit a field that was not measured. Never write a guess. `totalBrotliBytes` = `brotliBytes` + `audioBrotliBytes`. `rivals` uses the case name as key. `order` is the engine order of one round. A full release run is `--final` with all scenes and 3 or more runs. `busy` is true on each other run, and on a full release run when the 1-minute load is `cores` or more.

```json
{ "$schema": "https://json-schema.org/draft/2020-12/schema", "type": "object",
  "required": ["schema", "source", "commit", "time", "env", "scene", "n", "seed"],
  "$defs": { "num": { "type": "number" }, "int": { "type": "integer" }, "str": { "type": "string" },
    "pct": { "type": "object", "required": ["p50", "p99", "n"], "properties": {
      "p50": { "$ref": "#/$defs/num" }, "p99": { "$ref": "#/$defs/num" }, "max": { "$ref": "#/$defs/num" }, "n": { "$ref": "#/$defs/int" } } } },
  "properties": {
    "schema": { "const": 1 }, "source": { "enum": ["headless", "device", "native"] }, "status": { "enum": ["ok", "dnf", "absent"] }, "gpuExclusive": { "enum": [true, null] },
    "session": { "$ref": "#/$defs/str" }, "commit": { "$ref": "#/$defs/str" }, "dirty": { "type": "boolean" },
    "time": { "type": "string", "format": "date-time" },
    "env": { "type": "object", "required": ["machine", "browser", "width", "height", "scale"], "properties": {
      "machine": { "$ref": "#/$defs/str" }, "browser": { "$ref": "#/$defs/str" }, "adapter": { "$ref": "#/$defs/str" },
      "profile": { "$ref": "#/$defs/str" }, "width": { "$ref": "#/$defs/int" }, "height": { "$ref": "#/$defs/int" },
      "scale": { "$ref": "#/$defs/num" }, "timerStepMs": { "$ref": "#/$defs/num" }, "playMinutes": { "$ref": "#/$defs/num" } } },
    "scene": { "enum": ["S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "physics"] }, "variant": { "$ref": "#/$defs/str" }, "n": { "$ref": "#/$defs/int" }, "seed": { "$ref": "#/$defs/int" },
    "frameMs": { "$ref": "#/$defs/pct" }, "cpuMs": { "$ref": "#/$defs/pct" }, "serialMs": { "$ref": "#/$defs/pct" },
    "stepMs": { "$ref": "#/$defs/pct" }, "gpuPeakBytes": { "$ref": "#/$defs/int" },
    "load": { "type": "object", "additionalProperties": { "$ref": "#/$defs/num" } },
    "race": { "type": "object", "required": ["steps", "digest", "blood", "js"], "properties": { "steps": { "$ref": "#/$defs/int" },
      "digest": { "$ref": "#/$defs/str" }, "blood": { "$ref": "#/$defs/pct" }, "js": { "$ref": "#/$defs/pct" } } },
    "gpuPassMs": { "type": "object", "additionalProperties": { "$ref": "#/$defs/pct" } },
    "missedFrames": { "$ref": "#/$defs/num" }, "drawCalls": { "$ref": "#/$defs/int" },
    "allocBytesPerFrame": { "type": "object", "properties": { "wasm": { "$ref": "#/$defs/num" }, "js": { "$ref": "#/$defs/num" } } },
    "brotliBytes": { "$ref": "#/$defs/int" }, "audioBrotliBytes": { "$ref": "#/$defs/int" }, "totalBrotliBytes": { "$ref": "#/$defs/int" },
    "loadAvg": { "type": "array", "items": { "$ref": "#/$defs/num" }, "minItems": 3, "maxItems": 3 }, "cores": { "$ref": "#/$defs/int" }, "busy": { "type": "boolean" },
    "order": { "type": "array", "items": { "$ref": "#/$defs/str" } },
    "rivals": { "type": "object", "additionalProperties": { "type": "object", "required": ["status"], "properties": {
      "status": { "enum": ["ok", "dnf"] }, "cpuMs": { "$ref": "#/$defs/pct" }, "serialMs": { "$ref": "#/$defs/pct" }, "error": { "$ref": "#/$defs/str" } } } },
    "firstFrameMs": { "$ref": "#/$defs/num" }, "screenshotMs": { "$ref": "#/$defs/num" },
    "touchToGpuDoneMs": { "$ref": "#/$defs/pct" }, "stateHash": { "$ref": "#/$defs/str" }, "stepsPerSecond": { "$ref": "#/$defs/num" },
    "testSuiteMs": { "$ref": "#/$defs/num" }, "editToVerdictMs": { "$ref": "#/$defs/num" } } }
```
