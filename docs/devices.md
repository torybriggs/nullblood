# Devices and test targets

A game must work on a phone. We test on one modern iPhone, with a small screen and with a large one that is almost square. No other phone was tested.

## A modern iPhone

| | Small screen | Large screen |
| --- | --- | --- |
| Refresh | up to 120 Hz | up to 120 Hz |
| Safari viewport, portrait (CSS px, measured) | **382 × 580** | **669 × 743** (819 with small toolbar) |
| Safari viewport, landscape (CSS px, measured) | **594 × 368** | **951 × 537** |
| devicePixelRatio (measured) | 3 | 3 |

Chip: A20 Pro, 7-core GPU. Safari 27.3 has WebGPU compute and `timestamp-query` (measured).

WebGPU on this phone (measured, 2026-12-17): features include `timestamp-query`, `shader-f16`, `float32-filterable`, `float32-renderable` and `subgroups`. Limits: 44 storage buffers per stage, 1 GiB storage binding, 32 KiB workgroup storage, 1,024 invocations per workgroup.

Traps on this phone:
- `screen` always reports the same size, also on the large screen. Use the viewport and resize events, never `screen`.
- The large screen has about 2.8 device pixels per CSS pixel, but `devicePixelRatio` says 3.
- The user agent says iPhone OS 18_7. The string is frozen. Do not read the version from it.

The measured viewports come from a real phone (Safari 27.3, 2026-12-17). Lists on the web give the size of the panel. Use the measured numbers: they include the Safari toolbars.

Speed reference from the same phone: a 384² simulation used 3 to 7 ms of compute and 3 to 6 ms of render, at 59 to 60 fps. The phone gets slower when it is warm. Keep the total GPU time at 8 ms or less, so that a warm phone holds 60 fps.

## What the phone shows

### Real play, the newest visit of each game

`tools/phone --table` makes this table from `captures/telemetry/device.jsonl`. Times are MST. Safari 27.3.1, medium quality (Spin: high).

| Game | Start | `main` then | Minutes (visits, all) | Late | Late, no pair | 3D picture, scale | Processor p50 / p99, ms | First picture, s | Screen |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| afterglow | 12-28 10:30 | 6c466ffb | 2.2 (2, 3.0) | 66 (0.8 %) | 11 (0.1 %) | 0.66 to 1.00 | 1.3 / 3.5 | 3.3 new | large, portrait |
| aurochs | 12-28 00:32 | e6ec61ec | 1.3 (2, 3.1) | 1 (0.0 %) | 0 (0.0 %) | 1.00 | 4.6 / 5.9 | 2.4 new | large, portrait |
| claim | 12-28 00:45 | b5d0e820 | 1.6 (1, 1.6) | 7 (0.1 %) | 1 (0.0 %) | 2D | 0.5 / 1.4 | 0.7 new | large, portrait |
| gilt | 12-28 00:28 | e6ec61ec | 0.9 (3, 2.8) | 6 (0.2 %) | 2 (0.1 %) | - | 0.1 / 1.7 | 1.5 new | large, portrait |
| kite | 12-27 22:51 | 3effd7c6 | 0.8 (2, 1.9) | 45 (1.6 %) | 1 (0.0 %) | 2D | 0.5 / 1.2 | 0.3 | large, portrait |
| knell | 12-28 00:42 | 2c9314cc | 1.4 (3, 4.7) | 67 (1.3 %) | 3 (0.1 %) | 2D | 0.6 / 4.6 | 0.9 | large, portrait |
| lamplighter | 12-27 22:53 | 87b43f8a | 1.2 (1, 1.2) | 20 (0.4 %) | 1 (0.0 %) | 2D | 1.0 / 1.6 | 0.5 | large, portrait |
| heartstitch | 12-29 01:08 | d685852a, build 9eefe721 | 2.5 (2, 7.6) | 306 (3.3 %) | 1 (0.0 %) | 2D | 1.0 / 5.5 | 1.3 | large, landscape |
| myriad | 12-27 23:52 | 13a4f7b9 | 0.7 (2, 1.6) | 24 (1.0 %) | 13 (0.5 %) | - | 2.0 / 4.5 | 1.2 new | large, portrait |
| skein | 12-28 00:29 | e6ec61ec | 1.3 (1, 1.3) | 10 (0.2 %) | 4 (0.1 %) | - | 0.1 / 1.0 | 1.2 new | large, portrait |
| smelt | 12-28 00:52 | 98e55e3a | 0.8 (4, 5.5) | 3 (0.1 %) | 0 (0.0 %) | 2D | 2.7 / 4.2 | 0.8 | large, portrait |
| spin | 12-27 22:03 | 99565a4e | 0.6 (1, 0.6) | - | - | - | 0.3 / 0.5 | - | large, portrait |
| spire | 12-27 23:47 | 13a4f7b9 | 0.8 (3, 2.8) | 27 (0.9 %) | 2 (0.1 %) | - | 0.1 / 1.3 | 1.5 new | large, portrait |
| thrift | 12-28 00:58 | a37fd4b5 | 1.0 (2, 1.9) | 32 (0.9 %) | 2 (0.1 %) | 0.78 to 1.00 | 1.1 / 8.8 | 0.6 | large, portrait |
| slumberfell | 12-29 11:25 | 3758cea1, build 6a2db72c | 3.1 (13, 43.5) | 21 (0.2 %) | 3 (0.0 %) | 1902 × 1074, 1.00 | 0.9 / 4.7 | 8.2 new | large, landscape |

- **Late:** frames that came later than 25 ms. **Late, no pair:** without a late frame and an early one after it that take two frames together. Safari makes such pairs at a tap. In two visits of Heartstitch and Slumberfell on 2026-12-29, 302 of 305 and 40 of 44 pairs have the mark of a tap. Older rows have no such mark.
- **`main` then:** the newest `main` at the start of the visit. The build can be older. `build` is the start of the SHA-256 of `game.wasm`.
- **Minutes:** this visit (number of visits of 18 s or more, minutes of all of them). **Processor:** the middle p50 and the highest p99 of the parts of 10 s.
- **First picture:** `new` means that the page waited more than 0.4 s for shaders. Only Heartstitch and Slumberfell are without the time in the background: the other rows do not have it.
- **3D picture:** the last size, then the lowest and highest scale. `-` means no data. Until 2026-12-28 21:30, scale 1 was 1.25 pixels for each CSS pixel. Now it is the full canvas.
- **No GPU times.** WebKit keeps the times of an older frame for a pass with no work. The repair (`dc77db32`) was not on `main` in any of these visits. Slumberfell thus shows 52 ms for `skin` in one row.
- **Never on the phone:** Shelf, `labcost`, `labdense`, `labdraw`, `labforge`, `labhall`, `lablevel`, `labrain`, `labtext`, `labtiles` and `labyard`. **Only in the test page or for less than 18 s:** `bench3d`, `lab2d`, `labaudio`, `labgfx` and `labmodel`. The other labs have a visit, and the tool prints them.
- **Only before a large change:** Afterglow, Aurochs, Gilt, Skein, Spire and Thrift. Since then Safari draws 1 sample at the full canvas, and the size control is new. Kite, Lamplighter and Myriad each have more than 350 new lines. Only Heartstitch and Slumberfell have a visit after 2026-12-28 21:30.
- **Not known:** a game in play on the small screen (only six labs and the title screens of three games ran there), a warm phone, and why Gilt, Skein and Spire show 0.1 ms. Their stored plays need 0.7 to 1.0 ms.

### The test page

A stored play of 4 to 5 s for each of seven games, run `20261228074712-e566` (b5d0e82, large screen, portrait): 0 frames lost, and the hash after 2,000 ticks is the same as in Node. `tools/phone 20261228074712-e566` prints it. A stored play is not a touch.
The runs before it measured title screens only. Do not use them for the speed of a game. `tools/phone --list` has them all.

- **Taps with no game:** 134 of 1,200 frames came late on a page with no canvas, no WebGPU and no touch listener. In all 60 frames of the record, the next callback came early, and the two together take 33.8 ms (median).
- **`missedFrames` counts only lost frames.** `latePairs` counts a late callback with an early one after it. Records before 2026-12-28 08:00 UTC have both in `missedFrames`.
- **Kernels:** the Blood kernels need 0.95 to 1.17 times the time of C. All 160 layers of sound need 6% of one core. 1 million particles at 1920 × 1080 need 12.3 ms (p99, `serialMs`, run `2d95`). At 2 million the module stops with a trap.
- **Compile together:** Safari makes 8 new pipelines in 1.67 and 1.72 s in turn, and in 0.79 and 0.82 s together: 2.1 times faster.
- **GPU ms does not show the work.** The GPU clock follows the load. The same calibration pass needs 0.58 ms at a light load and 0.18 ms at full load. 200,000 and 500,000 particles at 60 fps both need 3.57 ms, but the calibration needs 0.585 and 0.230 ms. Compare `work` in `tools/phone` (GPU ms ÷ calibration ms), and read p99 for the safety margin. Gilt, title screen: 26 at low, 34 at medium, 38 at high.
- **Open fault, `labgfx`:** the check of GPU values or files in `Checks.poll` failed in Safari. It passed before the picture and file checks came in (bdde820). The record does not have the wrong values. The page now keeps the last log lines of a game that fails.
- **Cost of each part:** `/bench/`, button "What does each part cost" (`?auto=costs` starts it with no tap). It needs about 2 minutes, and no hand. It shows ms for overdraw, leaves, lamp shadows, water and a second camera at medium and high, and `tools/phone` prints them next to the Mac. The Mac numbers are in `skills/nullblood/references/performance.md`. There is no phone run yet.
- **Slumberfell part by part:** `/bench/?auto=slumberfell`. One tap on START, no hand. It draws the start, the wood and the open hand, and then it leaves out one part at a time. The full picture comes again at the end, because a phone gets warm. `tools/phone` prints ms, share and the real size of the scene. There is no phone run yet.
- **4 samples are slow in Safari on the Mac.** Slumberfell, M3 Max, alone on the GPU, run `20261229041111-1350`: 15.9, 10.1 and 19.3 ms with 4 samples, and 2.5, 2.2 and 2.1 ms with 1 sample and no other change. Chrome on the same Mac needs about 2 ms for both. A real play of 20 s in WebKit at 1902 × 1074 went from 36 to 48 fps (GPU shared) to 60 fps with the full canvas (df49dcac, GPU alone). The phone had 21 and 29 ms in the pass `scene` before the change (2026-12-28 21:01), and it has no row after it. `?auto=samples` compares Gilt, Aurochs, Skein and Afterglow in the same way.
- **Page stop:** Safari stopped the test page in three runs, after 26 or 27 games in one page: twice at `myriad` low, and once at `labpost` high (`2d95`). So one game is not the cause. In `2d95`, 26 old games were not collected, although the page had freed their GPU objects. The sum of the old games is the probable cause. It is not proven. The test page now loads again after 8 old games. That is not tested on the phone.
- **Memory of pages that the player left:** Safari 26.6 on the Mac kept the GPU memory of each game page. After 15 game pages in one tab, the page process grew from 434 to 2,638 MB. The host now gives the memory back at `pagehide`. With `main` at 87b9141 the same test grew from 471 to 922 MB (highest 1,090). With a return to the gallery after each game (`--back`) it grew from 480 to 1,144 MB (highest 1,297). The same game in each round shows what stays: about 54 MB for each page, and about 70 MB with `--back`. 20 s later only 32 to 49 MB less was in use. `Cache-Control: no-store` over https does not help (gilt 570 against 555 MB after 8 pages). One cause is found with small control pages: Safari keeps the page that the player left, and with it a `WebAssembly.Memory` that the code still holds. A page with only 30 MB of Wasm memory grew from 104 to 342 MB in 8 visits. With the reference dropped at `pagehide` it grew to 169 MB. So the host now drops the game at a leave (`close` in `host/wasm.js`). With that, the 15 games with `--back` end at 781 MB after 5 s, not 1,095 MB (that one after 20 s), and the highest value is 983 MB, not 1,297. The rest: a page with only a WebGPU canvas that is cleaned and removed still leaves about 11 to 15 MB. An empty page leaves about 4 MB. An empty large buffer that asks for a collection, together with an empty page at the leave, gave no clear gain (756 MB), so it is not in the host. Each number is one run with a shared GPU. The phone is not measured. `tools/memory --visit` does this test.
  **New measurement of 2026-12-29** (`main` 17a257cc, the 15 games of the gallery, medium, WebKit of Safari 26.6.2 in our own program, a shared GPU). With `--back`, 5 s after the last game, the page process has 138 and 145 MB in two runs, and the GPU process 309 and 311 MB. The highest page value is 839 MB, while Afterglow is open. With no return to the gallery, one run ends at 227 MB, and the highest value is 903 MB. The games, the engine and the test program are not the same as on 2026-12-28, so the difference from 781 MB has no single known cause. From 2026-12-28 17:01 to 17a257cc, `--visit` did not wait for the start of a game: do not use its numbers of that time.

- **Late frames come with touch.** Two "Lost frames" runs (`20261228060034-0146`, `20261228060329-6ad9`, labfeel): 73 of 1,800 and 40 of 1,795 frames came late in play. With no touch, 0 of 899 came late in both. 97 of the 100 late frames in the log came less than 20 ms after a touch event. In most of them, the interval and the next one add up to about two frames, so the callback was late and the display probably lost no frame. The CPU work of a frame is about 1 ms. The GPU read, the telemetry and the scale make no difference (0 to 2 late frames in 900). One finger that moves with no new touch is in those cases, so the cause is in the start or the end of a touch. The next point shows this.
- **The late frames of a tap do not come from our code** (`20261228062611-f691`, labfeel, large screen, portrait, 8 s for each case). Taps: 48 to 60 late frames of about 480 in each of the five cases. One finger that moves with no new touch: 0 of 479. The case `none` takes away each touch, pointer and click listener, and still has 53. I read the listener list of the game frame in Chrome to prove that. In this run `none` still had `gesturestart`, `gesturechange` and `contextmenu` listeners. `none` does not have them after this run. `preventDefault` on `touchstart` does not help (60). The callbacks are late, but none is missing: about 480 callbacks came in each 8 s. A late interval and the next one are 37 to 41 ms together, about 2 to 2.5 frames. We do not know what the display shows. Safari is the cause: taps on a page with no canvas, no WebGPU and no listener give the same pairs (`20261228074712-e566`, above). The game time stays correct with such a pair of intervals (a test in `engine/core/app_tests.blood`), and the picture uses the timestamp of the browser.
- **Touch** (`20261228060629-9811`): from the touch to the next frame of the game 33 ms (p50) and 39 ms (p99), to the end of its GPU work 41 and 46 ms. The time of the display comes after that. Two fingers and a drag cause no zoom, no scroll and no cancelled touch. The game continues after a new screen size during play, and the canvas fits. The first tap makes a sound.

- **Sound** (the same run): a person hears the tone, the music and the effect, the music in silent mode, and all of it after another app was open. 0 gaps. Safari reports 176 ms of output delay, for a plain tone of the browser too, so the engine does not cause it.

Not measured yet: heat.

## What the phone sends, and how to play a visit again

A game page of `tools/serve` sends a record each 10 s to that server, and one when the page goes away. A public copy (`tools/pack`) has no such address, so it sends nothing.
All of it stays on the computer of the server, in `captures/telemetry/device.jsonl` of the main checkout. `?telemetry=0` stops the records of each 10 s and the inputs. Then only one row goes at the end.

- **The row (`source: "device"`)** has the frame times, `gpuMs` (one frame, the latest one), `gpuMeanMs` (the mean of the frames since the row before). `wait` in both is the time in which no pass of the game runs. In a row without `wait`,
  from an older build, this time is in the next pass. The row also has the size of the 3D picture,
  the text of `Sim.state` with the place of the player, the hash of the state, the tick, the number of bodies that moved, and the SHA-256 of the build.
- **The start in the row:** `loadMs` has the page time in ms at the end of each step. `pipelines` − `open` is the wait for the shaders, and `frame` − `pipelines` is the time after them.
  `loadMs.hidden` is the time before the first picture in which the page was hidden. A hidden page draws no frame, so subtract it from a step, or leave the visit out.
  `shaders` has `known` (this build had a complete start here in the last day, so no workers ran), `workers`, `given` and `done` (pipelines), `ms`, the compile time of all workers together,
  `draw`, the time of their empty draws (Safari makes the machine code there), and `bad`, the number of empty draws that were not valid. `bad` must be 0.
  **A true first visit** has `known: false` and a large `ms`: without workers, the shaders of Slumberfell took 8.0 s on the phone. A new build with the same shaders also has `known: false`, but its `ms` is near 0,
  because the browser has the shaders already. A row from before `shaders` was there has only the wait to show it: 5 to 9 s in a first visit, and less than 0.4 s with a full cache.
- **The inputs (`source: "inputs"`)** are the keys and the places of the fingers since the last part, the seed, the screen and the saved game with its settings (language, less motion) at the start. No text of a person is in them: the game
  has no text field, and the sheet of the report button keeps its keys. If the server does not confirm a part, the page sends it again.
- **The builds:** the server keeps the last 10 builds that a phone played, 1 GB at most, in `captures/telemetry/builds`.

`tools/phone --replay [SESSION]` plays a visit again with the same build. It compares the state at each row, then draws the last 2 s before each row in WebKit at the size of the phone, and prints the
GPU time of each pass beside the phone. `--rules` leaves out the picture. Visits from before 2026-12-29 have no inputs, so they cannot be played again.

## GPU budget of the 3D games at medium

Target: 10 ms or less on the GPU at p99, and 60 fps always. Mac M3 Max with the GPU alone, `tools/harness/budget.mjs`, quality 1. ms of GPU for one frame, p50 (p99). "After" is as in live play (`--paces 1`).

| Game, moment | Profile | Before | After | At scale 0.66 | Phone before | Phone after, p50 / p99 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Spire, `climb` tick 700 | phone-large | 0.87 (1.35) | 0.56 (0.84) | 0.42 (0.87) | 11.5 to 17 | 8.3 / 14.2 |
| | phone-large-land | 0.93 (1.45) | 0.58 (0.92) | 0.44 (0.79) | | |
| Gilt, `win` tick 450 | phone-large | 2.03 (2.54) | 0.70 (1.12) | 0.61 (1.01) | 7 to 17.6 | 8.5 / 13.4 |
| | phone-large-land | 1.93 (3.16) | 0.71 (1.12) | 0.63 (1.12) | | |
| Aurochs, `win` tick 300 | phone-large | 1.18 (1.56) | 0.83 (0.90) | 0.86 (0.98) | 13.6 to 19.1 | 8.3 / 13.3 |
| | phone-large-land | 1.25 (1.35) | 0.89 (0.93) | 0.85 (0.94) | | |

Phone after: run `20261228074712-e566` at b5d0e82, large screen. Both phone columns are from before the repair of the GPU times (above). No game dropped a frame, and the picture scale stayed at 1. **60 fps holds, but p99 is still above 10 ms in the three games.** The ratio of the Mac does not predict the phone: it gave 2.5 to 6 ms for Gilt. A probable cause is the GPU clock, which falls when the load falls: three different games have almost the same p50. Not proven. The Aurochs saving is from its own thread (grass light at the vertices).

- The rows of this table are from before 2026-12-28 21:30, with 4 samples. Now Safari draws 1 sample at the full canvas (above).
- **What was slow:** a WGSL `switch` that selects the material (see `research/performance.md`), clouds and sparks in the large material shader, and the light of the sky in each frame. In live play the sky now needs 8 frames for one change.
- **Adaptive size** (`engine/gfx/pace.blood`): the 3D picture has 6 sizes from 1 to 0.66 of the normal width and height. With one sample, as in Safari, the normal size of a phone at medium is all of the canvas (1902x1074), and 0.66 is 1255x709. It is for the time when 0.72 is late. `GROWS` in `engine/r3d/scene.blood` permits sizes above the normal one, up to the canvas. It is off. The HUD keeps its size. It uses a part of the same textures, so a change makes no new texture.
- **Signal:** the mean time between displayed frames in windows of 1 s, without the longest frame. Above 17.2 ms it looks 0.5 s more. If this is late too, it calculates the size that needs 14 ms and goes there in one change. The first size comes from 4 pictures at the title.
- **The first 8 seconds:** if the first picture was in time, the size does not change for 8 s. In session e6d09f another thing held the phone from 1.9 s after the first picture until the page closed, 3.2 s later. Our work was small, but the size
  went to 0.66. If the page was hidden during the start, the first measurement counts only above 100 ms, and else the size starts normal: session 26bbdc measured 21.8 ms after its time in the background, where other visits of that night gave 13 to 15 ms, and started at 0.72.
  The price: a game with a fast title and a slow first place is late for up to 10 s. No phone has played this part yet.
- **A burst of stops:** a frame above 125 ms is a stop, and no size repairs it, so it does not count. Stops count when there are 3 s more of them than of other frames. In session eae22bdb, 16 frames took 157 to 334 ms in 4.4 s.
  The control of that day went to 0.66 and needed 3 minutes to come back to 0.92. With the late frames of that visit in the new control, the size does not change.
- **The early try:** the full size was in time for 10 s, then it was late, and the smaller size is in time at once. Then the full size comes back after 10 s in time, in one step. A burst of shorter late frames (e6d09f, played after 40 s) thus has the full size again 10 s after its end.
  A load that stays makes this try fail after less than 2 s, and the next try waits 1 minute. Until 2026-12-29 the first try came after 30 s and went half of the way.
- **The end picture of Slumberfell is expensive:** in eae22bdb the size went from 0.92 to 0.78 there. In play at 0.92 the scene needed 6 to 7 ms. The end picture needed 13 to 14 ms at 0.78. So this change was correct.
- **A larger size** comes after 30 s in time, or after 6 s when the camera jumps. If it is not the early try, the first one goes half of the way to the normal size. When the picture is late again in the next 2 minutes, the wait becomes 1 minute, then 5 minutes. Before 2026-12-29 the wait went back to 20 s after 10 good seconds, so the size went up and down in places near the limit.
- **A late picture gets larger only when the pixels are not the cause.** The smallest size stays for 60 s. Then, if it is still late and it saved less than a third of the expected time, the control shows a larger size for 2 s. If that is not slower, it stays, and the next test comes after 8 minutes, at a camera cut, or when the time changes by 15%. Before 2026-12-29 this test came at once, so a phone whose load still grew got the full size again.
- **Proof:** two sessions of Slumberfell on the phone (54093c76 and bf0873b9) are in `engine/gfx/pace_tests.blood` as GPU times. The old rule makes 5 changes in each of them. The new rule makes at most 5 in the first (115 s; one is an early try that fails) and at most 3 in the second (110 s), where the picture gets small one time and stays small. That is a model. Then the phone played it (3f9007, 3 min 42 s): 2 changes, and never below 0.92.
- **Telemetry:** `sizes` counts the changes of a session. `lateTaps` counts the late frames with a touch, which Safari makes. The marks of a touch are `tap down` and `tap up`; before 2026-12-29 they were `down` and `up`.
- **The fault until 2026-12-28:** the control compared the last small step (0.72 to 0.66) only. It then showed the full size for 2400 to 7200 frames. Slumberfell on the phone: 16 of 19 records had the full size, and a frame needed 17 to 42 ms.
- **Other causes:** when the processor needs more than 60% of a late frame, the size does not get smaller, and a small picture may grow. When two sizes have the same even 33.3 ms, the display shows 30 pictures in a second (low power mode), and 33.3 ms is in time.
- **Where:** quality 0 and 1 of each `Scene`, and each quality of `Scene.open_plain`. A scene with TAA and the renderer of Myriad keep their size.
- **Upscale:** Catmull-Rom with 5 reads in `grade.blood`, when the image is smaller than the canvas. It costs 0.03 ms on the Mac (`present` 0.06 to 0.09), which is not in the table. When the control made the picture smaller, a sharpen step (0.3) gives back a part of the detail: 78% to 93% of the full size at 0.78, and 68% to 81% at 0.66. The flicker stays at 98% to 101% of the full size. It costs 0.02 ms in WebKit on the Mac at 1902x1074.
- `?pace=0` turns it off. Captures and measurements use it, and `tools/load` does not. `nullblood.perf().renderScale` shows the size now, and `sceneWidth` and `sceneHeight` its pixels. `?stats` shows the same pixels on the screen. The hash is equal at 1 and 0.66.

## Test profiles

`tools/shot` and `tools/play` take `--device`. DPR 3 sets the CSS size; the render resolution is a quality decision.

| Profile | CSS size | Use |
| --- | --- | --- |
| `phone` | 382 × 580 | Smallest target. Thumb controls and text must fit. |
| `phone-land` | 594 × 368 | Low height. |
| `phone-large` | 669 × 743 | Almost square. |
| `phone-large-land` | 951 × 537 | Main 3D view on the phone. |
| `desktop` | 1920 × 1080, DPR 1 | Default capture. |
| `desktop-hi` | 2560 × 1440, DPR 1 | Performance target. |

## Rules for each demo

- It can be played with touch only. Touch targets are 44 CSS px or larger. Nothing important is below a thumb or in the safe area (`viewport-fit=cover`, `env(safe-area-inset-*)`).
- A rotation or a new window size changes the viewport during play. The game state continues and the camera and HUD adapt. No reload.
- Text is 12 CSS px or larger on the small screen, with a contrast of 4.5 or more. `tools/screen <game>` measures the text and the touch targets.
- No page scroll, zoom, text selection, or callout during touch play. Audio starts on the first touch.
- Default quality on the phone: `medium`, with a render scale that holds 60 fps. Dynamic resolution is permitted.
- WebGPU needs a secure page. Tailscale gives HTTPS.

## Open a build on a phone

WebGPU needs HTTPS, and `tools/serve` gives plain HTTP on this computer only. A tunnel or a proxy gives the HTTPS. With [Tailscale](https://tailscale.com/kb/1312/serve):

```sh
tools/publish                                             # or tools/build <game>
tools/serve 5230
tailscale serve --bg --https=8443 http://127.0.0.1:5230   # only your own devices can open it
```

`performance.now()` and GPU timings in headless Chrome do not show the speed of a phone. Only a session on the phone does. The page sends its times to the server, so each session is a measurement: `tools/phone`.
