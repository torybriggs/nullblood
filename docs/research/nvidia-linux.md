# Chrome on Linux with an NVIDIA card loses the GPU

A workaround is in the host. It is for a probable fault of the driver. **The cause is not proven.**

Computer: Omarchy, RTX 3080, driver 620.85.02, Wayland, screen 2560 × 1440. Date: 2026-12-28.

## The fault

Many games one after the other in one Chrome: after 10 to 17 games the picture stops. The kernel writes `Xid 13`: "Illegal Instruction Encoding" or "Shader Program Header Error". Sometimes the GPU process of Chrome crashes in `libnvidia-eglcore` while a thread compiles a pipeline.

It stopped at a different game each time, also at small 2D games (Kite, Spire, Skein). Thus one bad shader is not the cause.

## The test

One series: the 21 games of the gallery, one after the other, in one new Chrome in full screen. Each game starts, does 600 ticks and gives its hash. The two kinds ran in turns, so that a warm cache or the state of the driver did not decide the result.

| Pipelines | Good series | Good games before the stop | Failed memory mappings in the kernel log |
| --- | --- | --- | --- |
| All at the same time | 0 of 6 | 11, 10, 17, 14, 12, 10 | 1 to 4 in five series, 0 in one |
| One at a time | 6 of 6 | 21 in each | 0 in each |

In the first four series of "one at a time", a script in the page did it. In the last two, the host did it.

Then the three games that failed first, with 10 s of play each: Marble (`labhall`), Thrift and Aurochs. One at a time: 5 good runs of 5 for each game, and no message in the kernel log.

## What we do

`oneAtATime` in `host/gpu.js`: on NVIDIA with Linux, a pipeline starts when the one before it ends. The desktop host has the same rule (`one_by_one` in `native/src/gpu.c`). All other computers start their pipelines as before.

`?compile=all` and `?compile=one` change it for one page.

## What it costs on this card

The start of a game with an empty shader cache of the driver, in ms, one run of each:

| Game | All at the same time | One at a time |
| --- | --- | --- |
| Afterglow | 994 | 2731 |
| Aurochs | 455 | 857 |
| Thrift | 437 | 575 |
| Myriad | 321 | 399 |

With a warm cache, Aurochs starts in 0.38 to 0.44 s and Thrift in 0.31 to 0.41 s (one at a time). Marble needs 5 s in both forms and with each start: one slow pipeline decides it. That is a separate problem.

## What we do not know

- The cause. One explanation fits: threads of the driver that compile at the same time collide when they map memory for shader code. The message `dmaAllocMapping_GM107: can't update VA space for mapping` came before most of the faults. But it did not come in the last bad series.
- If the fault comes after much more than 21 games, or in a session of some hours.
- Other cards, other drivers, and Windows with NVIDIA.
- How much the number of games counts. In the old form, one start of Marble alone in a new Chrome failed (14:52), and later single starts of the same games were good.

# Indirect draws of the dense meshes stop the GPU on the same card, in the desktop host

A repair is in the desktop host. **Why the driver stops is not known.** Computer and date as above. Slumberfell of f19ea1c7.

## The fault

In a window on the desktop (144 Hz), Slumberfell plays for a moment up to 5 s. Then one job of the GPU does not end, and the kernel writes `Xid 109, CTX SWITCH TIMEOUT`. The desktop and the other programs continue. The 13 games of the gallery play in the same host at 2560 × 1440 with no fault. They have no indirect draw. Slumberfell has 7 for each picture, all for the dense meshes (the giant and its hand).

## The runs that found it

All with the same Slumberfell, quality 2, a window of 1280 × 800 at 144 Hz, 10 s, one change for each run. In runs 1 to 4, each pass was its own submit, so the host could tell which passes ended.

| Run | Time | What was different | Result |
| --- | --- | --- | --- |
| 1 | 17:16 | nothing | stopped, picture 70. "dense late" ended, "prepass late" did not |
| 2 | 17:17 | no dense meshes | good, 1,438 pictures |
| 3 | 17:19 | wgpu checks the numbers of an indirect call and draws from its own buffer | stopped at the same pass |
| 4 | 17:21 | a direct draw of 1,500 clusters in place of each indirect draw | good, 1,438 pictures |
| 5 | 17:22 | Chrome, 12 s, about 839 pictures with indirect draws | good |
| 6 | 17:39 | the repair, no trace | good, 1,413 pictures: p50 6.94 ms, p99 7.02 ms, 0 late |
| 7 | 17:41 | the same as run 6, one picture saved at 8 s: the giant is there | good, 1,409 pictures: p50 6.94 ms, p99 7.01 ms, 0 late |

The card was at 49 °C or less. Each stop ended the game with exit code 3, with no crash record and no fault of the desktop.

## The repair

The desktop host sets `Caps.direct_draws` for NVIDIA with Linux. Then `engine/r3d/dense.blood` draws with a direct call:

- The count comes from the scene. `Dense.most` makes the same choice of levels as the shader `objects` and takes all clusters in them, up to the room of the list. A test compares it with the choice of `clusters_of`.
- The vertex shader reads the count of the GPU. All corners of a cluster after that count go to one point, so it makes no pixel.

Without the bit, the shader text and the calls are the same as before. The browser host does not set it, because run 5 was good. `NULLBLOOD_DIRECT=0` or `1` changes it for a test.

**The picture is the same** (Mac, direct against indirect). `labdense`, 12 pictures, also the first one after the scene shrinks, and a camera that jumps: 0 different bits. A wrong variant without the count test had 4.1 % wrong pixels in the first picture after the shrink. Slumberfell: 0 different bits.

**The cost** (Mac M3 Max, 2560 × 1440, quality 2, processor and GPU one after the other, p50 of 200 pictures, two turns). Only a host with the bit pays it.

| Game | Indirect | Direct |
| --- | --- | --- |
| Slumberfell, 2 dense objects | 10.3 and 10.4 ms | 11.0 and 9.9 ms |
| Marble (`labhall`), thousands of statues | 9.5 and 9.1 ms | 13.8 and 12.9 ms |
| `labdense`, 576 stones | 7.6 and 6.2 ms | 15.0 and 13.4 ms |

**One full game** (17:57, the Slumberfell of `main` 0dbfa71a, gamescope with a limit of 60 Hz, the game had 1152 × 720 pixels, quality 2). A pilot played it from the start to the end in 332 s, with `--play`. 19,922 pictures: p50 16.67 ms, p99 16.80 ms, max 37.11 ms, 1 late. No Xid, no error, 52 °C at most. This run shows that a full game works. It is no proof of the repair, because a short run in gamescope was also good before it (below). Runs 1 and 3 against 4, 6 and 7 are the proof.

## What is not known

- Why the driver stops. In run 3 wgpu checked the numbers of each call, so a wrong number is not probable. Chrome makes indirect draws on the same driver and does not stop, so a part of the desktop stack also counts: wgpu, how it uses Vulkan, or our host.
- A full game in a window at 144 Hz: the longest run there is 10 s.
- If other indirect draws stop too. No other part of the engine uses them.
- A missing barrier is open. The Vulkan checks found none, but on lavapipe the giant is not in the picture, with the old draws and with the new ones. So these checks saw no visible clusters. Nobody looked for the cause of that.
- Marble and `labdense` with the repair on this card, other cards and other drivers. A Steam Deck has an AMD chip, so this says nothing about it.

## Earlier runs, before the indirect draws were known as the trigger

| Run | Result |
| --- | --- |
| Full screen 2560 × 1440, no change | stopped, 7 of 7 |
| Window of 1280 × 800 | stopped, 1 of 1 |
| gamescope, 1280 × 800 at 60 Hz | good, 531 pictures, 1 of 1 |
| No window, picture by picture | stopped, 1 of 2 at 2560 × 1440 |
| The host waits after each pass | good, 411 pictures |
| It waits after passes 1 to 14 | good 2 of 3 |
| It waits after passes 15 to 28 | good 1 of 1 |
| It waits at one place in each picture (4 places) | stopped, 4 of 4 |
| Each pass in its own submit, no wait | stopped, 2 of 2 |
| A wait before each frame | stopped, 1 of 1 |
| `quality` 1; no test for hidden clusters; no compute work for the sky; no grass and trees | stopped, 1 of 1 each |

A wait makes the fault rarer. It is no repair, and it costs too much. Other people report the same message with other games and drivers, with no public cause ([NVIDIA forum](https://forums.developer.nvidia.com/t/xid109-ctx-switch-timeout-driver-crashes-in-many-applications/283722)).

The switches to look for such a fault are in `native/README.md`.

# Black pixels in Aurochs on the same card

Some single pixels at the edge of the hills are black (value 0), in the desktop host and only on NVIDIA. The Mac has none. Not repaired, and the cause is not verified.

Three places in `games/aurochs/coat.blood` can give no number, because WGSL does not define `pow` of a base below 0. Line 114 has `pow((r.y - 0.16) / 0.17, 2.0)`. Lines 122 and 143 have a base of `1 - abs(dot(...))`, which rounding can take below 0. The repair is `x * x` for the first, and `saturate` around the others. Look at the picture on an NVIDIA card before and after.
