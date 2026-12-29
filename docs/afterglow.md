# Afterglow on Nullblood

Afterglow is an electric motorcycle game with 12 levels in 4 chapters. The original uses TypeScript, three.js and
planck. This is a full port in Blood: `games/afterglow`.

## Rule of the game

Each level must always be possible to complete from start to finish in one ride. These things guard the rule:

- `games/afterglow/ride/golden_tests.blood` rides all 12 levels to the finish. The marks are equal to the original to
  the last bit.
- `games/afterglow/plays/*.play` has one full ride for each level, with real keys, through the menus:
  `tools/play afterglow --headless --script games/afterglow/plays/<level>.play`.
- The bot in `ride/bot.blood` finds such a ride again after a change of a level or of the bike.

## Parts

| Folder | What it owns |
| --- | --- |
| `ride` | The bike, the ground, the machines, the tricks and the rules. 120 steps in a second, all numbers `f64` |
| `levels` | The 12 levels, with the same numbers as the original |
| `land` | Road, sky, lamps, weather |
| `far` | The country behind the road, one file for each chapter |
| `bike`, `gear` | The bike with its rider, and the machines |
| `fx` | Camera, sparks, dust and slow motion |
| `ui`, `words.blood`, `menu.blood`, `save.blood` | Title, level map, pause, result, touch pads and the save |
| `voice` | Sounds, and one song for each chapter |
| `art` | Colors, and the wave of light that goes over the land |

`world.blood` connects the ride with the menus. `view.blood` connects the picture. The physics is `nullblood.box2d`, a port of
the parts of planck that the game uses.

## What makes the picture fast

The first version needed 3.5 ms of GPU time for one picture at 2560x1440. The original needs about 2.1 ms. Three changes
closed the gap:

1. **Baked noise.** `soft_noise`, `soft_fbm` and `cloud_fbm` read one texture. `value_noise` and `fbm` calculate up to 30
   layers of noise for each pixel of the sky. Use the soft functions in each pixel shader. The pattern repeats after 64,
   32 or 8 units.
2. **One pass** (`Scene.open_plain`), with 1 sample and a filter in the last pass, or 4 samples at High in Chrome. It has no depth pass, no TAA and no screen passes. The style of the game
   does not need them.
3. **Near things first.** The bike, the machines and the road go before the far country, and the sky is last.

Quality 0 has no sun shadow, one sample, and plain cut faces.

## Result, 2026-12-28

Both games run in one page, in turn, with the card alone. The places are one in each chapter and the finish of the first
level. "Picture" is the time from the draw call until the GPU has finished, mean of the places.

A modern iPhone, large screen in portrait, canvas 1338x1638, run `20261228185310-a68a`, port 0d9c020:

| Case | Original | Port | Port, run 1 (4e00db5) |
| --- | ---: | ---: | ---: |
| Medium, picture | **1.45 ms** | 2.65 ms | 4.51 ms |
| High, picture | **2.81 ms** | 3.46 ms | 11.07 ms |
| High, finish | **4.13 ms** | 5.19 ms | 17.84 ms |
| Real frames at 60 fps, late (original High, port Medium) | 25 of 1808 | **8 of 1807** | 5 of 1808 |
| Main thread (the same) | 2.9 to 3.9 ms | **2.1 to 2.5 ms** | 1.9 to 2.5 ms |

Mac, `bench/afterglow/compare.mjs --final`, port d24f039, load 2.6 to 6.7:

| Case | Original | Port |
| --- | ---: | ---: |
| Chrome 2560x1440 High, picture | 2.03 ms | **1.51 ms** |
| Chrome 2560x1440 High, main thread | **0.69 ms** | 1.04 ms |
| Chrome 2560x1440 High, all processes | **4.64 ms** | 8.30 ms |
| Safari 2560x1440 High, picture | 2.01 ms | **1.41 ms** |
| Safari 2560x1440 High, main thread | 0.77 ms | **0.66 ms** |
| Safari 2560x1440 Medium, picture | **0.82 ms** | 1.07 ms (3D picture 2024x1138) |
| Weak laptop, imitated: 1366x768 Low, main thread 4 times as slow, picture | **0.66 ms** | 1.29 ms |
| The same, main thread | 1.64 ms | **1.56 ms** |
| 1366x768 Low, the processor draws, ride | **45 ms** | 151 ms |
| Download, Brotli | **297 kB** | 791 kB |
| First picture in Chrome | **0.30 s** | 0.51 s |

- Soft edges: the original has 1, 2 and 4 samples at Low, Medium and High. The port has 1 sample and a filter. At High in
  Chrome it has 4 samples. At Medium the original has no bloom, and the port has it.
- The port draws two to three times as many triangles.
- The imitated laptop is not a real one: the card and the other threads keep their speed.
- After this set, only WebKit uses joint shaders. `tools/load` then gives 0.65 s for the first picture in Chrome with no
  shader cache, not 0.76 s, and 2.45 s in Safari. The original has no number with this method.

## Known gaps

- A new quality loads the page again, so its row is only in the Settings of the title, not in the pause.
- L and a digit open each level, also a closed one. The plays use it.
- The trail of the bike does not take the color of the paint.
- With no TAA, thin wires can shimmer in motion. At Low, far wires can look like dashes.
- In The Spire, near houses can cover a part of the road.
- The first visit in Safari shows a still picture for about 2.5 s.
- A phone starts at Medium. The iPhone has time for High, but only the first test places are measured there.

## Measure it

- `tools/gpu node bench/afterglow/cost.mjs --finish` shows the cost of the picture in Safari in 15 seconds.
- `node bench/afterglow/compare.mjs --final` compares the original and the port, and makes the results page
  `dist/afterglow-bench/index.html`. `bench/afterglow/README.md` explains each number.
- `/bench/` has the button "Original against Nullblood" for the phone and for each computer with WebGPU.
- `tools/gpu` gives the GPU to one measurement. Do not measure while a merge runs.
