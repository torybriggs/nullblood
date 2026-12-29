# Afterglow against its original

The original uses three.js and WebGL 2. It is a project of its own and it is not in this repository: `ORIGINAL=<folder>` names its folder, and without it the comparison stops. `original.mjs` makes a copy in `.build/original`, builds it there, and never writes in that folder. The copy has two changes: no web font, so it sends nothing to another server, and a test interface that gives the game object.

| Command | What it does |
| --- | --- |
| `node bench/afterglow/page.mjs` | Makes all files in `dist/` for the phone test |
| `node bench/afterglow/compare.mjs` | The comparison on the Mac: 11 cases and the start. Each one holds the card alone, for one minute or less |
| `node bench/afterglow/compare.mjs --final` | The short set for a report: Chrome High, Safari High and Medium, the weak laptop, and the start. It builds the port, makes a new result file and then the results page |
| `node bench/afterglow/compare.mjs --built --browser safari --quality high` | One case only. All other numbers stay |
| `node bench/afterglow/report.mjs [--phone <run>]` | Makes `dist/afterglow-bench/index.html` from the last results |
| `tools/gpu node bench/afterglow/page-test.mjs [--browser safari]` | Tests the phone test on the Mac. In Safari, run it in parts with `--steps`: see the start of the file |
| `tools/gpu node bench/afterglow/cost.mjs --finish` | The quick price check of the port in Safari |

## The phone test

`page.mjs` makes three folders: `dist/afterglow`, `dist/afterglow-original` and `dist/bench`. Serve `dist/` with HTTPS, open `/bench/`, and tap "Original against Nullblood". It takes 2 to 3 minutes. `tools/phone` prints the result.

- **Pictures:** Medium and High, five places, both games open, in turn A B A B. The canvas of the original gets the pixels of the port. Its own Medium has fewer (1.5 for each CSS pixel, not 2).
- **Any browser with WebGPU** can open the page. On a computer it also has Low. So it can test a real weak laptop.
- **Ride:** each game opens two times, in turn, and selects its own look. A stored ride gives the input, so there are no touches.
- **Calibration:** a fixed piece of work after the pictures of each game. If its time is not equal for both games, the clock of the card was not equal.

## Where the time goes

The button "Where does the time go" of `/bench/` measures the port only (`site/bench/where.js`), at the wind farm and the finish, at Medium and High. It leaves out one part at a time and gives the gain. `tools/phone` prints the parts in the order of their gain. On the Mac: `tools/gpu node bench/afterglow/page-test.mjs --browser safari --plan where`.

- The parts overlap, so their gains do not add up. Without a near thing, the card paints the far things behind it.
- On the Mac the noise is about 0.3 ms. A card with little work can lower its clock, and then a gain looks too small.
- "1 sample in place of 4" has no gain where the port has 1 sample already.
- A new look of the game is `other` in the table until `LOOKS` has a line for it.

## Places

`PLACES` in `site/bench/rivals.js`: one place in each chapter, and the finish of the first level with its fireworks. Both games ride with the same stored keys. The sine of Blood and of the browser is not equal in the last bit, so the bikes move apart in a long ride. At these places they are less than 1 m apart, with no crash.

## Weak laptop

There is no weak laptop here. Two cases of `compare.mjs` imitate one part of it, at 1366x768 and Low:

- `slow`: the main thread of Chrome is 4 times as slow. The card, the other processes of Chrome and the threads that compile wasm keep their speed.
- `software`: the processor of the Mac draws (SwiftShader), for both games. It uses all cores, so nothing else can be measured at that time. It has one place and few pictures. Real laptops have a graphics card, so this is the worst case and not the usual one.

## Numbers

| Number | How |
| --- | --- |
| `pictureMs` | The same picture `n` times, then one wait for the card, divided by `n`. Median of 9, in three turns for each game (`software`: 2). It is the slower one of processor and card. |
| `rideMs` | The same, but 15 full frames of the ride: two steps, all updates and the picture. Median of 4. |
| `cpuMs`, `cpuP95Ms` | Main thread for one full frame, one frame in each turn of the browser. |
| `processesMs` | Processor time of all processes of Chrome for one such frame. Not in Safari. |
| `calls`, `triangles` | Counted at the WebGL or WebGPU interface for one frame, with shadows and post effects. |
| `indirect` | Draw calls whose triangles only the card knows. They are not in `triangles`. |
| `gpuMemoryMB` | Buffers and textures that the game asked for at that step of quality. Without the canvas, and without what the browser adds. |
| `firstPictureMs` | From navigation to the end of the first picture on the card. New Chrome profile, median of 5, server on this Mac, with the look that each game selects by itself (`firstLook`). |
| `warmPictureMs` | The same for the second visit in the same browser. It has the files and the compiled code (`warmLook`). The original starts at Low on the first visit and at its stored look on the second, so do not compare its two times. |
| `edges` | How the game makes soft edges in this case, read from its calls: more samples for each pixel, or one sample and a filter in the last pass. |
| `drawn` | Width and height of the 3D picture in pixels. It can be smaller than the canvas. Until commit e23503f, the port at Medium drew about 1.25 pixels for each CSS pixel, so its older Medium times are for fewer pixels. |
| `files` | Bytes of each file with Brotli 11, sound included. |

Ultra: the original has no such step. There the port at Ultra stands against the original at High.

## What is weak

- **`processesMs` is rough.** It has the empty work of the browser and moves by 30 % between runs.
- **`cpuMs` moves with the load of the Mac** (`load` in the result). WebGL and WebGPU both give work to another process, and `cpuMs` does not see it.
- **`firstPictureMs` compares two looks.** The original opens with Low, and Auto measures after that. The port opens with High. It has no network time, and macOS can have shaders of an earlier run.
- **Text on the screen.** The original has it in HTML, so `pictureMs` does not have its cost, and its pictures do not show it. The port draws it in the canvas.
- **Safari on the Mac has a hidden window** and no animation frames, so there are no real frame times from it.
- Below about 0.5 ms the card is almost empty. A difference there says little for a phone.
