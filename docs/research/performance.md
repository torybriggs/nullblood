# Blood 0.0.25 on WebAssembly

Apple M3 Max, 27 Dec 2026. Median ns per item in 11 shuffled rounds after warm-up.
Each cell gives Node 24.15 / headless Chrome 159. Lower is faster. The ratio uses
the fastest Blood time divided by C, before rounding. Small differences can be noise.

| Work | AoS | SoA | SIMD | Batch | Ptr | Wrap | Inline | Arena | C | Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Matrix 100k |2.58/2.50|5.61/5.58|2.07/2.00|1.00/1.00|3.69/3.58|4.97/4.83|5.03/4.92|6.83/6.75|1.01/0.92|0.99/1.09|
| Cull 100k |8.24/9.33|10.10/9.83|1.75/1.67|0.83/0.83|9.90/8.58|10.18/9.00|10.27/10.21|9.99/9.17|0.84/0.83|1.00/1.00|
| Particle 200k |0.91/0.90|0.34/0.33|0.43/0.42|0.37/0.35|1.28/1.19|0.34/0.33|0.34/0.33|1.33/1.29|0.36/0.35|0.94/0.94|
| Grid 10k |39.38/38.75|38.06/36.87|38.90/38.44|–|41.16/38.13|39.82/38.75|41.10/37.19|40.62/39.38|33.83/32.19|1.12/1.15|
| Radix 100k |3.89/3.80|3.90/3.70|3.71/3.60|–|3.97/3.90|3.28/3.30|3.62/3.45|3.93/3.75|3.19/3.20|1.03/1.03|

AoS uses checked records. SoA uses checked scalar columns. SIMD uses four lanes in
columns. It vectors only the motion in grid and the digit extraction (u32) in radix.
A key record has one field. Grid checks nine cells per moving circle and counts each
box overlap once. It uses five prediction times. Radix has four stable byte passes.
C uses the same four-item batches for matrix and cull and columns for the other tests.

## WGSL: select code with `if`, not with `switch`

Metal made slow code from a `switch` that selects a material for each pixel. Scene pass at quality 1 with an equal picture: Spire 0.83 to 0.40 ms, Gilt 1.25 to 0.28 ms.
No change in the 2D shape shader and in `grade.blood` (Knell 0.85 and 0.85 ms). So measure each case: `tools/harness/budget.mjs --patches`.

## WGSL: a painted look needs no light in its vertices

A `matte` look that sets `color` to zero and gives only `glow` still pays for the sun, the lamps and the sky at each vertex. The same look as `glow`, with
`sun_shadow` in the pixel, does not. One painted garden, 1.04 million triangles in the scene pass, M3 Max, 1902x1074, medium, 14 pairs in turn in a quiet window:

| Browser | `matte` | `glow` | Middle of the pairs | Each draw four times | Two equal builds |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebKit | 2.45 ms | 2.32 ms | **-4.9 %** | -12.1 % | 0.0 % |
| Chrome | 2.46 ms | 2.28 ms | **-7.1 %** | -13.3 % | 0.0 % |

A phone is not measured. The picture is not equal in each bit. In WebKit 0.04 % of the pixels change by more than 1 of 255, at the borders of triangles: Metal
gives other values for `fwidth` and `dpdx` there when other code is in the shader. With fixed derivatives the difference is 0, and depth and place are equal.

## WGSL: a pixel pays for the longest look in its shader

In Safari on the Mac a simple card in one shader with a long look (a sky, a road) costs almost as much as the long look,
also when that code does not run. `Scene.split = true` gives each look its own shader. The pictures are equal (difference 0).
Afterglow at Medium, 1600x1200, mean of four chapters and two places of the finish, one hold of the GPU:

| Shaders | ms |
| --- | ---: |
| Three: glass `glow` looks, solid `glow` looks, `surface` looks | 3.26 |
| Each `glow` look alone | 2.83 |
| Each look alone | **2.11** |

The price is load time, so the default is no split. Measure the first picture before you use it.
In WebKit, one joint shader for each type of look (clouds and sparks, painted with a shadow, matte, lit) with the same form and layout draws first with a split. It has only the looks of the first
level. The shader of each look replaces it when it is compiled.

Afterglow, `tools/load`, GPU alone, this Mac, 2026-12-28. The first visit has no shader cache:

| Time to the title (first visit) | Chrome, High | Safari, Medium |
|---|---|---|
| Before (`d883e17`), two runs | 0.78 s | 4.8 to 4.9 s |
| No joint shader, one run | 0.66 s | 4.4 s |
| Joint shader (`041b44e`), two runs | 0.75 to 0.77 s | 2.5 to 2.6 s |
| Joint shader only in WebKit (now), one run | **0.65 s** | **2.45 s** |

All shaders are ready after 4.1, 3.6, 5.3 and 2.4 s in Chrome, and after 7.9 to 8.0, 7.2, 7.2 to 7.3 and 7.7 s in Safari.
On a second visit, each build shows the title in 0.2 to 0.3 s. In Safari, 0.7 s of the first visit come after the
last shader that the title needs. The cause is not known. No phone was measured.

## Slumberfell: the shaders before the first picture in Safari

GPU alone, this Mac, quality 1, phone size, files on this Mac, 2026-12-28 (`fe252786`), one run each:

| Visit | `open` ends | Shaders ready | First picture | All ready |
| --- | ---: | ---: | ---: | ---: |
| First | 1.8 s | 7.4 s | 8.5 s | 11.2 s |
| Second | 1.8 s | 1.8 s | 1.9 s | 1.9 s |

At 17:40 on the same day, the first visit showed its picture after 7.0 s. The cause of the difference is not known.

This list has the shaders that the first picture waits for (`f69dd8aa`). Safari compiled them one after the other, with no cache.
The sum is 8.0 s. In the game they compile together, so do not add these times to the times above.
The shaders were recorded in Chrome, so a shader that only Safari makes is not in the list.

| Shader | ms |
| --- | ---: |
| `trees` | 651 |
| `land` | 640 |
| `grass` | 614 |
| `bark` | 606 |
| `scene`, five shaders | 497, 431, 425, 292 and 111 |
| `effects`, two shaders | 425 and 20 |
| `trees shadow` | 354 |
| `water` | 343 |
| `shadow` | 316 |
| `detail bake` | 279 |
| `sky` | 276 |
| `sky_step` | 269 |
| `clouds` | 201 |
| `r2d shapes` | 193 |
| `dense clusters` | 184 |
| `near land` and `far shade` | 172 each |
| `air noise` | 132 |
| `finish` | 131 |
| `dense objects` | 114 |
| `far land` | 110 |
| `leaves` | 30 |

The four plant and ground looks take 2.5 s of the 8.0 s. No phone was measured.

### The stop after START

WebKit, live, GPU alone, this Mac, quality 1, 951x537, one run each. START came 2 s after the first picture, then a run of 8 s.
Before is form D with the sharpen step (`e73068e8`). After, a compile does not make the picture smaller (`e217821b`).

| | Before, first visit | After, first visit | Before, second | After, second |
| --- | ---: | ---: | ---: | ---: |
| First picture | 10.2 s | 11.3 s | 1.9 s | 1.9 s |
| All ready | 13.1 s | 12.4 s | 2.0 s | 2.0 s |
| Longest frame in the 10 s after START | 581 ms | 97 ms | below 33 ms | below 33 ms |
| Pipelines that compile after START | 13 | 3 | 1 | 0 |
| Size of the 3D picture at the end | 0.72 | 1.00 | 1.00 | 1.00 |

The wait for the first picture did not change on purpose, and one run cannot tell 10.2 s from 11.3 s. The stop came from pipelines
that compile after the first picture. Most of them had no use at quality 1: `trees depth` 360 ms, `air` 294 ms, `air lay` 230 ms,
`grass depth` 222 ms, `dense late` 157 ms, `pyramid` 130 ms. Slumberfell does not make them now. The rain (`falling`, 464 ms) compiled during
play. `Effects.expect_fall` makes it at the start.

A START in the first second after the title can still meet a compile. No fight, no camp and no phone was measured.

The sound also costs time at the start. In Chrome, `audio.prepare` makes the start about 0.2 s longer (Slumberfell 1.79 to 2.00 s, Heartstitch 0.41 to 0.62 s).
In WebKit it is 1 to 2 ms.

### Safari compiles in one line for each page, so the host uses workers

WebKit 21624.5.1.11.3, macOS 26.6.2, this Mac. WebKit has one queue for each page or worker, and it compiles one pipeline after the other in it.
More GPU devices in one page do not help. 24 shaders of Slumberfell with no cache, on a shared GPU, so only the proportions count:

| Where | All compiled | Then the same in the page |
| --- | ---: | ---: |
| The page | 5.1 s | |
| 4 workers | 1.8 s | 0.06 s |
| 8 frames | 1.2 s | 0.06 s |

A worker cannot give a pipeline to the page. But the page then finds the compiled shader in the cache of the browser, about 2 ms for each one.
`host/apart.js` uses this, only in Safari and only when no complete start of the same build is known on this device:

- At most 4 workers. Each one gets 6 pipelines in advance, because the page is busy while a game builds its world.
- The page asks for its own pipeline when the worker has it. If no worker answers for 5 s, or one fails, the page compiles the rest itself.
- After a complete start, `localStorage` has `nullblood/<game>.shaders` for one day: the build, the quality and the browser. The next visit then starts
  no workers. A wrong mark makes a start slower, never broken.
- `?compile=all` turns the workers off, and `?compile=apart` turns them on in each browser. A test that changes the decimals of the shaders, to have no
  cache, must change them in the workers too: `tools/load` and `tools/lib/pages.mjs` do it.

Slumberfell, quality 1, 951x537 at scale 2, files on this Mac, GPU alone, 2026-12-28 (`d3d5d4af`). Three runs each, in alternation. Middle (range) in seconds:

| | No workers | 4 workers |
| --- | ---: | ---: |
| First visit: shaders ready | 10.4 (10.4 to 11.3) | 3.7 (3.7 to 4.2) |
| First visit: first picture | 11.6 (11.6 to 12.5) | **4.9** (4.9 to 5.4) |
| Second visit: first picture | 1.93 (1.88 to 1.95) | 1.91 (1.90 to 1.93) |
| Highest memory of the graphics process | 846 to 883 MB | 855 to 866 MB |

- The workers end before the first picture, so they take no time from the title.
- Between "shaders ready" and the first picture, the page stood still for 1.1 to 1.3 s, with and without workers. The next part has the cause and the repair.

### Safari makes the machine code at the first draw

In Safari 26.6 (WebKit 7624.5.1.11.3) a render pipeline that is "ready" has only its Metal library. `RenderPipeline::renderPipelineState()` makes the
machine code at the first draw, for one pipeline after the other, and the page waits in `prepareForDisplay`. A sample of the graphics process shows it.
A compute pipeline is complete when it is ready. With a full cache the first draw is fast.

So each worker makes one empty draw with each new render pipeline (`drawNothing` in `host/compiler.js`). It draws no vertex in a target of one pixel.
The dummies for the bindings come from the descriptors, so a game gives no list.

Slumberfell, quality 1, 951x537 at scale 2, empty cache, WebKit on this Mac, GPU alone, 2026-12-29. Three pairs, in seconds:

| | No empty draw | Empty draw |
| --- | ---: | ---: |
| First picture | 5.91, 5.16, 5.10 | **5.20, 4.36, 4.34** |
| From "shaders ready" to the first picture | 1.47, 1.27, 1.22 | 0.07, 0.05, 0.05 |
| Highest memory of the graphics process | 855 to 908 MB | 880 to 910 MB |

- A draw that is not valid cannot stop a game: it has its own error scope, and the record counts it (`shaders.bad`). A draw that does not end stops after 2 s.
- `tools/load slumberfell --play`, one pair with the GPU alone: 4.74 s without and 4.47 s with the empty draw. So the gain is 0.3 to 0.8 s. The sound service of macOS was busy in that hour, and it was not measured during the pair.
- The newest source of WebKit makes the machine code before "ready". The phone agrees: in session eae22bdb (Safari on the phone, workers but no empty draw) only 0.21 s are between "shaders ready" and the first picture.
  So the empty draw can gain at most that on the phone. It is for Safari on the Mac. No phone has run it yet.
- **The workers on the phone:** eae22bdb was the first start of a new build. 4 workers gave 46 of 46 pipelines, with `known: false`. Shaders ready at 3.33 s, first picture at 3.54 s. Before the workers, such starts took 9.9 to 11.3 s.
  It is one visit, and nobody knows what Safari had in its cache: `shaders.ms` was 3,868, and a true first visit can need more.

### Slumberfell makes the giant and the hand at each start

Not built. This is a proposal with its measurement. The formulas of `Land.build` make both meshes in each visit. To find the most that a file can save, one build had no giant and no hand.
Slumberfell, quality 1, WebKit on this Mac, GPU alone, 2026-12-29, both builds without the empty draw. Three pairs, first picture in seconds:

| | With the formulas | No giant and no hand |
| --- | ---: | ---: |
| First visit, empty cache | 4.99, 5.34, 5.78 | 5.61, 4.79, 5.78 |
| Second visit | 1.87, 1.96, 2.21 | **0.61, 0.60, 0.67** |

- **A first visit gains nothing that we can see.** The page waits for the shaders, and the world is ready before them.
- **A later visit gains at most 1.3 to 1.5 s.** The time to read and unpack a file is not in these numbers. The phone is not measured: its later visits take about 1.9 to 2.1 s.
- **The price is download.** Giant (79,335 vertices) and hand at cell 1.0 (36,798), finest level only, gzip: 3.2 MB like a `.glb`, 1.74 MB as exact numbers in our order, 0.89 MB rounded, 0.54 MB rounded and in a better order.

The proposal:

1. `tools/build` runs the wasm of the game in Node, and the game writes the file. The formulas stay the only source. The native host uses them, because it has no `load_file`.
2. The code to pack and unpack is in Blood. The rounding is a part of the calculation, so a test can ask for equal meshes from the file and from the formulas.
3. The pipelines of the dense meshes must start in `open`, or the workers do not get them.
4. `tools/lib/compress.mjs` must compress the new type of file. Today it does not.

### Safari compiles each type of texture

WebKit 21624.5.1.11.3, macOS 26.6.2, this Mac (M3 Max), GPU alone, 2026-12-28. No phone was measured. Each number is the best of 3 compiles
of a small pipeline, and each compile had new decimals, so nothing came from a cache.

| Textures that the pixel shader reads | ms |
| --- | ---: |
| None, a short or a long shader | 10 |
| One `texture_2d` | 91 |
| Six `texture_2d` | 89 |
| One `texture_2d_array` | 89 |
| One `texture_3d` | 84 |
| One `texture_cube` | 88 |
| One `texture_depth_2d` | 50 |
| One storage texture, in a compute shader | 78 to 87 |
| `2d` and `2d_array` | 160 |
| `2d`, `2d_array` and `3d` | 226 |
| The same and two types of depth image | 306 |

- The number of textures of one type is free, and so is the length of the shader. The number of types is the price.
- Each stage pays by itself. A `texture_2d` in the vertex and in the pixel shader costs 168 ms.
- A type in the layout costs also when the shader does not read it: a cube 40 ms, a 3D image 31 ms. A second image of the same type costs nothing.
  A stage pays only for the groups that it uses and for the entries that its `visibility` shows.
- A storage buffer costs nothing: 11 ms.
- The rule gives 6.6 s for all shaders of Slumberfell. The measured sum is 7.1 s.

## WGSL: Safari runs the pixel shader for each sample

One full-screen triangle in Safari: 1.55 ms with 1 sample, 5.85 ms with 4 (`bench/afterglow/samples.mjs`). Interpolation,
format, depth and resolve do not change it. On the iPhone, Afterglow with 1 sample in place of 4 took 70 % less time
(run `20261228182759-80c2`). Chrome does not have this cost. `gpu.caps.sample_shading` is true in WebKit. There,
a `Scene` that asks for 4 samples gets 1, and the filter of `grade.smooth`.
The light of a pixel then has the limit that it has with 4 samples (`brightest` in `scene.blood`), so that small bright dots do not glitter.

Slumberfell, start view, medium, Safari on the M3 Max with the GPU alone, 2026-12-28. ms for one full frame, scene targets of 1902x1074:

| Form | ms |
| --- | --- |
| 4 samples | 40.5 |
| 1 sample, nothing else changed | 4.0 |
| 1 sample and the edge filter | 4.3 |
| Prepass and TAA | 4.3 |

The factor is 10 and not 4. The reason for the rest is not known. No phone was measured.

All of Slumberfell on 2026-12-28, in ms for one frame (p50, WebKit, M3 Max, medium quality, the GPU alone). "Before" is ac03b847 with 4
samples. "Now" is e73068e8 with 1 sample, the edge filter, trees that draw their depth first, and the shorter grass. The table compares two
versions of the game: the art and some camera places are different too. The table above compares only the samples, in one later version.
Before, a phone drew the smaller picture and made it larger. Now it draws each pixel of the canvas.

| View | Before, 1189x671 | Before, 1902x1074 | Now, 1902x1074 | Before, 836x1024 | Before, 1338x1638 | Now, 1338x1638 |
| --- | --- | --- | --- | --- | --- | --- |
| Title | 13.3 | 16.5 | 2.7 | 9.0 | 13.2 | 2.5 |
| Start | 13.7 | 17.7 | 2.9 | 9.3 | 14.5 | 2.5 |
| Valley run | 13.8 | 18.5 | 2.6 | 10.3 | 14.7 | 2.4 |
| Camp | 9.0 | 9.0 | 2.5 | 7.0 | 8.3 | 2.3 |
| Great hand | 3.5 | 5.3 | 2.5 | 3.2 | 5.1 | 2.5 |

**The budget of Slumberfell.** `tools/budget` measures each view of this table again, the lake and the night, next to a saved build (`REFERENCE` in `tools/lib/budget.mjs`). No view may take more than 3.2 ms
in two runs. No shimmer number may go above 1.2 (title), 2.4 (valley), 6.2 (run) and 3.9 (camp). `NOT VALID` means that the
Mac was slow: run it again. While you work, measure one view (`--view lake`). Run all of it one time, before you ask for a merge. The result is saved for the commit,
and `gate` accepts it if the commit contains the present `main`. Text, tests, sound and tools need no budget. A commit that changes `tools/clear` measures the reference again.

The strength of the edge filter comes from a test with a copy of `tools/clear`, as the mean of four views of Slumberfell in Chrome. The true
picture had 4 times the pixels and 4 samples. The tool itself uses 1 sample and no filter for its true picture, and gives a little more shimmer and error. The filter takes away 10% of the shimmer and 14% of the error. A weight of 0.5 for single dots has the same shimmer and
error as 0.75, and 9% more fine detail. A longer search or a lower limit changes nothing.

**Thin lines, 2026-12-30.** The filter took away most of a line of one pixel, because such a line has two edges and no side. Before a wall with a light of 4,
a dark post of one pixel kept 11 % of its strength. Now it keeps 95 % or more, and a light post is no longer too thick. All 32 cases of `tools/harness/edges-test.mjs`
at the full size are nearer to a picture with 9 samples. If the 3D picture is smaller than the canvas, the filter now runs before the enlargement, and the edges
of an enlarged picture are smoother. What it does not do:

- A scene with much fine detail is not calmer. In one walk the shimmer was equal, within 1 %.
- Enlarged, an edge with little contrast is softer than before. A line of one pixel still has gaps there: no sample hit it.
- `Scene.show` with a picture smaller than the canvas is a little softer than before.

GPU ms for one frame at 1902x1074, Chrome with one sample, M3 Max, medium quality, the median of 120 frames, two runs:

| | All passes of `post`, before | after | Frame, before | after |
| --- | --- | --- | --- | --- |
| Full size | 0.16 | 0.25 | 2.31 | 2.41 |
| Enlarged from 1427x806 | 0.19 | 0.24 | 1.85 | 1.90 |

No phone was measured. The enlarged picture needs one more image: 16 MB at 1902x1074. The scene makes it when it first draws a smaller picture, and keeps it until
the next change of size.

### A page with `?paused` is not in play

The scene makes the light of the sky in one of two ways. In play it makes one of 4 parts in each second frame. In a capture it makes all of it
in each frame that changed. `gpu.pace.live` selects the way, and only `nullblood.pace(ms)` sets it. So a test that calls `nullblood.step(1)` and
`nullblood.draw()` measures the capture: `sky` is then 0.36 to 0.39 ms in each frame of Slumberfell. Call `nullblood.pace(16.6)` before each `draw`.

A trial made the light only after a change that a person can see. The first measurement had this error and gave a gain
of 0.3 ms. In play the gain is 0.04 ms (`run`: 3.462 to 3.423 ms, WebKit, M3 Max, medium quality), so we did not keep it.

## Zones: ground that a game makes while the player walks

`games/labsquares`, 2026-12-30, Apple M3 Max, one build, one run for each row, the GPU alone, on a cool computer. No phone was measured. The ground has squares of 16 m.
A zone holds 1, 4 or 9 of them. It comes when its middle is nearer than 72 m and goes at 92 m. Mixed ground: most squares have 20 KB, and some have 0.6 MB or 4.4 MB.
Even ground: each square has 0.14 MB, with leaves and plants. The memory of the game was 22.1 MB in all rows, from the first frame to the last.
Run it again: `tools/gpu node bench/worlds/run.mjs squares '{"block":2,"seconds":10}' --chrome`.

| Browser | Ground | Squares in a zone | m/s | Late frames | Longest frame, ms | Work of a frame, ms: p50 / p99 / most | GPU memory, MB: end / most | Draw calls: p50 / most | Most sent in a frame, MB | GPU ms, standing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Chrome | mixed | 1 | 56 | 0 of 1798 | 16.7 | 0.33 / 2.22 / 3.78 | 86 / 92 | 101 / 129 | 0.65 | 0.64 |
| Chrome | mixed | 1 | 5.6 | 0 of 599 | 16.7 | 0.21 / 0.95 / 2.38 | 84 / 84 | 103 / 129 | 0.65 | 0.80 |
| Chrome | mixed | 4 | 5.6 | 0 of 599 | 16.7 | 0.20 / 0.81 / 3.15 | 89 / 90 | 103 / 137 | 0.65 | 0.82 |
| Chrome | mixed | 9 | 5.6 | 0 of 599 | 16.7 | 0.17 / 0.35 / 1.78 | 89 / 89 | 96 / 137 | 0.72 | 0.71 |
| Chrome | even | 1 | 5.6 | 0 of 598 | 16.7 | 0.39 / 1.07 / 1.95 | 83 / 84 | 225 / 237 | 0.16 | 0.66 |
| Chrome | even | 4 | 5.6 | 0 of 598 | 16.7 | 0.34 / 0.80 / 0.84 | 92 / 94 | 222 / 252 | 0.16 | 0.65 |
| Chrome | even | 9 | 5.6 | 0 of 598 | 16.7 | 0.28 / 0.82 / 1.09 | 90 / 90 | 202 / 259 | 0.72 | 0.55 |
| Chrome | mixed | no zone | 56 | 0 of 598 | 16.7 | 0.26 / 1.77 / 1.83 | 120 / 120 | 101 / 129 | 0.65 | 0.70 |
| WebKit | mixed | 1 | 56 | 0 of 1798 | 20.0 | 0.24 / 1.48 / 1.90 | 66 / 73 | 101 / 129 | 0.65 | 0.68 |
| WebKit | mixed | 1 | 5.6 | 0 of 598 | 19.0 | 0.20 / 0.68 / 1.96 | 64 / 64 | 103 / 129 | 0.65 | 0.65 |
| WebKit | mixed | 4 | 5.6 | 4 of 598 | 22.0 | 0.24 / 0.38 / 1.80 | 70 / 71 | 103 / 137 | 0.65 | 0.68 |
| WebKit | mixed | 9 | 5.6 | 0 of 598 | 20.0 | 0.18 / 0.38 / 1.56 | 70 / 70 | 96 / 137 | 0.72 | 0.62 |
| WebKit | even | 1 | 5.6 | 1 of 598 | 30.0 | 0.38 / 1.22 / 1.86 | 64 / 65 | 225 / 237 | 0.16 | 0.64 |
| WebKit | even | 4 | 5.6 | 3 of 598 | 30.0 | 0.38 / 1.24 / 1.50 | 73 / 75 | 222 / 252 | 0.16 | 0.65 |

- A hidden zone has no draw call. With all zones hidden, the GPU needs 0.20 to 0.23 ms for the empty picture. To show them all took one frame of the usual length.
- With no zone, the memory of the GPU grew from 83 to 120 MB in 560 m. No buffer was sent again.
- The 8 late frames are all in WebKit, with 1 and 4 squares in a zone. The work of the game was 2 ms or less in each frame there. The cause is not known.
- A square of 4.4 MB in 10 meshes, one made in each frame, shows after 10 frames (`games/labsquares/world_tests.blood`).

## Skins: the points are only on the GPU

`games/labherd` has creatures of 6,390 points with a line, 0.8 MB each on the GPU. It starts with 6, and more come during play. MacBook Pro with an
M3 Max, Chrome, one run each, 2026-12-30. No phone measured it. Before, the memory of the game kept all points, and a full buffer sent all of them again.

| New creatures | Game memory, before | now | Largest upload of a frame, before | now | Most memory in GPU buffers, before | now |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 18 MB | 8 MB | 5.8 MB | 0.4 MB | 15 MB | 15 MB |
| 10 in one frame | 45 MB | 15 MB | 13 MB | 4.3 MB | 18 MB | 18 MB |
| 10, one in each frame | 45 MB | 8 MB | 11 MB | 0.4 MB | 30 MB | 26 MB |
| 40 in one frame | 139 MB | 45 MB | 38 MB | 17 MB | 43 MB | 43 MB |
| 40, one in each frame | 144 MB | 8 MB | 21 MB | 0.4 MB | 59 MB | 74 MB |

- Slumberfell has 105 MB of game memory at its start, and had 128 MB. Its GPU buffers are the same, 49 MB.
- A picture of Slumberfell in WebKit took between 2.1 % less and 1.3 % more time than before in seven views, -0.2 % on average, in one valid run; the
  title was the slowest, by about 0.04 ms, and we did not prove that this is noise.
- While a buffer grows, the old one and the new one are there together. So the most memory is above the end. A buffer doubles up to 4 MB, and then
  grows by half. Calculated for each load from 1 to 100 creatures, one in each frame, the most is 1.9 times the used size, and 2.6 times at worst.
  Always double gives 2.1 and 3.0. The last row is a size where doubling had luck.
- All new skins of one frame are one growth. The GPU copies the old points, so old skins keep their pose, and TAA sees no jump.

### A place that arrives, on a phone

`games/labplaces` on a modern iPhone in Safari, 951 x 537 at scale 2, quality medium, 2026-12-31. One walk for each row, through 30 places, and through 15 in
the last row. The first place is there at the start, so it is no arrival.
Each place has 13 pictures. "Longest frame" is the longest time between two frames of one arrival. "Script" is the time of the game and the host in it.

| Downloads | Longest frame, median | Longest frame, worst | Script, median | Arrivals above 33.5 ms |
| --- | --- | --- | --- | --- |
| all 13 start in one frame | 45.1 ms | 46.4 ms | 43.6 ms | 26 of 29 |
| one starts in each frame (`3ce30221`) | 30.3 ms | 36.4 ms | 9.5 ms | 5 of 29 |
| the same, and a worker decodes the pictures (`7bd80962`) | 18.0 ms | 29.5 ms | 10.5 ms | 0 of 14 |

- The first build is `c3d91087`. The builds have other changes also. We think that the downloads made the script shorter, and that the worker removed most frames of 25 to 36 ms:
  25 of 29 arrivals had one before, and 1 of 14 after.
- All walks had 221 MB on the GPU and 64 to 65 MB for the game, the same after each round. A place was complete after 0.7 s in the median. In the
  first and the last walk the slowest took 0.68 s. In the second one, five took 0.9 to 1.1 s, and the cause is not known.
- The last walk has 2 frames above 25 ms of 2,123, 29.5 and 25.3 ms. The only large work with a name in them is the test page that sends its own report.
- `games/labvast` 32 (4 km, 611 MB of game memory, 267 MB on the GPU) opened in 11.5 s on the same phone. In 6 s of walk 2 of 361 frames were late, 33.7 and 32.6 ms.

### Many pictures in one turn of the page

A test page sent 3,751 pictures in one turn with no wait, and Safari on a modern iPhone took the device away: reason `destroyed`, no text, "Unable to make
command encoder". It happened in five of five steps, and in none of four after the loop waited for the GPU after each 16 pictures. The limit is not known. A game cannot do this: the host draws
one picture in each frame of the browser. A tool or a test that draws in a loop must wait, with `await nullblood.idle()`.

## Write it like this

1. For transforms and culling, keep four objects together. See [batches.blood](../../bench/kernels/batches.blood).
   Align to 16 bytes. Pad the last batch. Each matrix element holds four values.
   Keep this layout through upload or measure conversion. Fix the plane count at six.
   The batch test includes this change. In LLVM 23 Wasm disassembly the transform
   loop has ten vector loads, twelve vector stores and only the loop branch.
   Flat `load_slice` and `store_slice` retain repeated length checks.
2. For particles use plain SoA slices. LLVM emits `f32x4.mul` for the scalar loop.
   Use checked slices first. `Ptr.read_at` skips slice bounds but keeps null and
   address checks. It needs `std.Unsafe`. Test `@inline` on a small helper.
   Wrap and Inline change only the scalar SoA functions. Use `@overflow(wrap)`
   only where wrapping is valid or limits prove no overflow. Radix counts fit u32.
3. Keep output and scratch buffers. Arena uses `std.slice.new`, which reserves and
   initializes scratch. Grid and radix discard it. Matrix and cull copy results
   out. Particle copies state in and out. These costs include `copy_from`.
   Native tests found allocations for `Vec.slice` and `Vec.get` of an owned vector.
   `get_cloned` also clones. Use `v[i]`, `get_view` or `v[lo..hi]`.
   Reserve before push. Growth can allocate and move data.

This is the particle batch loop from the tested package.

```blood
pub fn particle_batch(mut ps: [Particle4], dt: f32) {
    let d = std.simd.f32x4.splat(dt)
    let g = std.simd.f32x4.splat(9.81 * dt)
    for p in mut ps {
        p.vy = p.vy - g
        p.x = p.x + p.vx*d
        p.y = p.y + p.vy*d
        p.z = p.z + p.vz*d
    }
}
```

Run `bench/kernels/run` or `tools/gpu bench/kernels/run --chrome`.
Target `wasm32-unknown-unknown`. Blood uses `--emit cdylib --opt 3` with SIMD128
on by default. Clang 23.1.8 uses `-O3 -msimd128 -mbulk-memory -ffp-contract=off`.
Blood was 64,116 bytes for 38 forms and its runtime. C was 4,893 bytes for five.
The harness checks every output word against C, all pairs for grid and a separate
unsigned sort. Times exclude setup, conversion and upload. No phone test.

## Large paintings, packed while they load

`nullblood.gfx.Paintings`, 2026-12-31, Apple M3 Max, the GPU alone, one run for each row. A copy of `games/labpaint` loaded a picture of 4620 x 2600 five times in 8 s, while it drew
its scene at 951 x 537. "Beside" is the memory on the GPU that goes away after the load. The decoded picture (48 MB) is not in it: it is in a worker, except in the last row.

| Way | Longest frame, WebKit | Frames above 20 ms | Ready after | Texture | Beside |
| --- | ---: | ---: | ---: | ---: | ---: |
| `Paintings`, BC7 | 19 ms, the same as with no load | 0 of 492 | 0.37 s | 16 MB | 22 MB |
| `Paintings`, rgba8 | 26 ms | 1 of 492 | 0.38 s | 64 MB | 70 MB |
| `load_part`, then `Mips.fill` | 26 ms | 2 of 492 | 0.39 s | 64 MB | 48 MB |
| `load_image`, then `Mips.fill` | 196 ms | 6 of 446 | in that frame | 64 MB | none |

- Chrome had no frame above 17 ms in all four. We did not measure how long its game stands still with `load_image`.
- The encoder takes WebKit 0.37 s to compile, one time, and not on the thread of the page. A device without BC does not compile it.
- The game goes on during that compile. With a painting asked for in `open` and a shader that WebKit did not know, the longest time without a tick was 36 to 43 ms in three cold starts
  (the compile took 0.45 to 0.50 s). When the first rows did not wait for the compile, it was 473 to 489 ms. With no load it is about 35 ms, which is one tick that the page saw late.
- Colors against the file, as PSNR on black: 43.5 dB for a sheet of 16 captures (`wall.webp`) and 45.6 dB for a figure with soft edges. The packer is the same, but paintings with finer grain
  had 39 to 40 dB. Smaller levels have more colors in each block: 41, 39 and 36 dB for the next three of the sheet. The mean of a channel moves by less than 0.6 of 255. rgba8 is at most 2 of
  255 from the file on each level. The times above and below are from pictures of the same sizes that are not in this repository.
- BC on phones: [the WebGPU standard](https://www.w3.org/TR/webgpu/#adapter-capability-guarantees) asks for BC, or for ETC2 and ASTC together. [Apple](https://developer.apple.com/metal/Metal-Feature-Set-Tables.pdf)
  gives BC to all its chips from the family Apple9 (A17 Pro, M3), and to some of Apple7 and Apple8 in iPadOS. Safari on a modern iPhone names `texture-compression-bc` in the record of our test page.
- Swaps: after 12 new paintings in the browser and 30 in the desktop host, the number of objects is that of the start, with all views, groups and passes. A swap uses 50 new numbers
  for objects, and the tables of the hosts keep the empty places: calculated 0.4 KB for each swap in the browser and 3 to 7 KB in the desktop host, until the game starts again.
- A new packed painting gets clear blocks in the frame of its load, from one buffer of 256 KB. Without them BC7 was opaque black until the picture came, in Chrome and in WebKit.
  For 4620 x 2600 this takes 0.08 ms on the thread of the page and 2.7 ms on the GPU, in WebKit (median of 24). The frames: a load each 0.75 s, and the builds without and with the
  fill took turns (two runs, 32 loads for each). In the six frames after a load, 4 were above 20 ms without the fill and 2 with it. Other jobs used the processor then, so these two
  numbers compare the builds, and the table above has the frames of a quiet Mac. Not measured on a phone.
- On a modern iPhone in Safari, 951 x 537 at scale 2, `7bd80962`, one run for each row, six loads one after the other in 8 s. "Most" is all memory of the game on the GPU:

  | Painting | Longest frame | Frames above 25 ms | Ready, median | Most |
  | --- | ---: | ---: | ---: | ---: |
  | 2048 x 1152, BC7 | 23.0 ms | 0 of 480 | 0.33 s | 66 MB |
  | 4620 x 2600, BC7 | 27.4 ms | 1 of 480 | 0.60 s | 106 MB |
  | 4620 x 2600, rgba8 | 20.4 ms | 0 of 481 | 0.58 s | 246 MB |

  In these three starts, with a shader that Safari did not know, the compile took 0.22 to 0.39 s, no time between two frames was above 17 ms, and the first painting was there after 1.2 to 2.6 s.
- Not measured: how many Android phones have BC.
