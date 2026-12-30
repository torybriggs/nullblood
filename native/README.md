# The desktop host

It runs the games of `games/` as real programs for the Mac (Apple silicon) and for Linux (x86-64). The Blood code of a game is the same as in the browser. This folder replaces only the files of `host/`.

| File | What it does |
| --- | --- |
| `get` | Downloads SDL and wgpu-native for the build, one time. `--linux` also gets the files for Linux. |
| `build` | Blood to machine code: one library for each game, and the host. `native/build knell` is the edit loop. |
| `check` | The two hosts are equal: the state and all commands of each stored play, here against Node. |
| `pictures` | The two hosts are equal: the picture at some ticks, here against Chrome. |
| `linux` | Copies the Linux build to the computer `LINUX_HOST` (its name for `ssh`) and links the host there, in the folder `LINUX_FOLDER` (default: `nullblood-native`). |
| `app` | Makes the program for a player in `dist/desktop/`: `Nullblood.app` and its zip, or the folder for Linux. |
| `cards` | Makes the labels of the start screen (`games/shelf`) in Chrome, from the card, the style, the faces and the pictures in `site/`. The host has no fonts. Run it after a change of `site/`; `app` refuses old labels. |
| `covers/` | Pictures of 1920 px for the large label, in place of the gallery picture of 960 px. Slumberfell: `tools/play slumberfell --quality 3 --script '30 idle; 2 Space; 275 idle' --shots 306 --frames DIR`. Heartstitch: the first 661 ticks of `plays/first.play`, tick 660. |
| `src/` | The host in C11. `window.c` is the loop, `gpu.c` runs the command buffers, `wait.c` draws the still and the bar while a game starts, `agent.c` is the line protocol. |
| `glue/` | The border between a Blood library and the host. |
| `packages/pictures` | PNG, JPEG and WebP files to pixels, in Blood. |

A new command in `engine/gfx/gpu.blood` needs both `host/gpu.js` and `native/src/gpu.c` in one commit. The same is true for a new call and a new signal. `host/tests/two-hosts.test.mjs` is a part of `tools/check` and fails when only the browser has it.

## Build and run

```sh
native/get                               # one time: SDL and wgpu-native. For a Linux build: native/get --linux
native/build --host shelf knell          # the Mac: .build/native/mac/
.build/native/mac/nullblood              # the start screen
.build/native/mac/nullblood knell        # one game in a window
native/check knell                       # needs dist/knell: tools/build knell
native/pictures knell --shots 120,600
native/build --target linux --host shelf knell && LINUX_HOST=mybox native/linux
```

Options of `nullblood`: `--size 1280x800`, `--full`, `--scale 1`, `--quality 0..3`, `--seed 7`, `--fresh` (no save), `--seconds 10`, `--robot SCRIPT`, `--play FILE` (the lines `key` and `step` of `--agent`, at normal speed). `--debug` turns on the debug menu (F1 or the key below Escape), and this computer keeps that; `--debug=0` turns it off, and `--debug="bloom=2;shadows=0.5"` starts with values and keeps nothing. At the end it prints one line of JSON with the frame times, the late frames, the peak of the sound and the errors.

Keys of the program: F11, Alt+Enter or Ctrl+Command+F is full screen. Hold Escape, or View on a gamepad, for 0.7 s to go back to the start screen. "Back to the gallery" in the pause of a game does the same.

## The start of a game

The first start of a game compiles its pipelines, and that can need many seconds. In this time the window shows the still of the game (`games/<game>/stills`, or its picture in the gallery) and a thin bar, as the page of the game does. Then the live picture comes through in 0.3 s. `gpu_on_wait` calls `attend` in `window.c` between the pipelines, so the window can move, change its size and close. Keys and clicks stay in the queue for the game. The first picture of the game goes to a texture that nobody sees, because it makes the last pipelines.

A long call of the game stops the bar and the answers of the window: the host cannot go into it. Slumberfell has one of 1.7 s, `Land.build`.

`startMs` in the report has three times after the selection of the game: `still`, the first picture; `gap`, the longest time with no new picture; `live`, the first picture of the game. Mac (M3 Max), 2560 × 1440, from the start screen, empty shader cache, Slumberfell, middle of three starts, 2026-12-29:

| | `still` | `gap` | `live` |
| --- | --- | --- | --- |
| Before | 8.4 s | 8.4 s | 8.4 s |
| Now | 0.07 s | 1.68 s | 8.0 s |

Linux (NVIDIA RTX 3080, version 0.7.2), 2560 × 1440, one run, 2026-12-29: 0.03 s, 3.92 s and 8.2 s. A second start of the game in the same run: 0.02 s, 3.43 s and 8.2 s, against 2.7 s until the game on the Mac. The driver wrote no shader cache in the home folder of that test, so it probably makes all pipelines again at each start. `wgpu` has a feature `PipelineCache` to keep them; the host does not use it yet.

For an empty shader cache on a Mac, start the program in an app with a new `CFBundleIdentifier`. A new file name is not enough: all programs with no bundle share one cache.

## For an agent

`nullblood GAME --agent` reads one command on each line and writes JSON. It opens no window. `--no-gpu` also leaves the GPU out.

| Command | What it does |
| --- | --- |
| `open SEED QUALITY WIDTH HEIGHT SCALE [TOP RIGHT BOTTOM LEFT]` | A new run. Width and height are pixels. |
| `step TICKS` | Moves the game. The clock stands still between two commands. |
| `key CODE 1` or `key CODE 0` | A key goes down or up. The names are those of `Input`. |
| `pointer ID X Y WIDTH HEIGHT DOWN [MOUSE]` | A contact. X and Y are 0 to 1. `MOUSE` is 1 for the mouse. |
| `draw ALPHA`, then `shot FILE.png` | Draws and writes the picture. |
| `snap` | The tick, the input, the full state and a hash of all commands so far. |
| `bench FRAMES` | Times of the processor and of the full frame. |
| `tune NAME VALUE`, `knobs` | The knobs of the game. |
| `recall FILE` | Gives the text of a save to the game. |
| `pace MS`, `resize …`, `numbers` | The render scale (-1 is off), a new size, and numbers of the GPU. |

Each game has a synth of its own while the program runs, because a synth knows a sound file by its name only. `SDL_LOGGING=audio=debug` shows each sound file that the host reads.

`--robot` plays in a real window, with events that go through SDL: `wait 1000; press Space; stick 1 0; pad a; full; blur 2000`. It has a virtual gamepad. `shot FILE` saves the picture of the window, and `hold stick 1 0; pad a; free stick` does two things at the same time. `close` closes the window. The script also runs while a game starts, and `ready` waits for its first picture. `tune hour 21` turns a knob, and `note lake` prints the times of the pictures since the last note, so one run measures many places. All steps: `src/robot.h`.

## When the GPU stops

The host then ends with exit code 3 and one line of reason, with no crash record. It also ends when a picture needs more than 8 s. These variables find the cause:

| Variable | What it does |
| --- | --- |
| `NULLBLOOD_TRACE=1` | Each pass is its own submit. After a loss, the host writes which passes ended. |
| `NULLBLOOD_SKIP=dense,skin` | A pass or a pipeline with one of these words in its name draws nothing. |
| `NULLBLOOD_WAIT="dense late,copy"` | The host waits after these passes, and `copy` is each copy of a buffer. |
| `NULLBLOOD_PASSES="0 99"` | A wait after each of these passes, with its name and time. |
| `NULLBLOOD_VALIDATE=indirect` or `all` | The checks of wgpu, which are off for speed. |
| `NULLBLOOD_DIRECT=0` or `1` | Direct draws for the dense meshes. Without it: only NVIDIA with Linux. |
| `NULLBLOOD_GPU_TIME=1` | In the report: `gpuMs`, the time of the GPU for a picture, and `passes`, the middle time of each pass. On a Mac, the picture has a wait for the screen in it, and passes run at the same time, so use it with `NULLBLOOD_FREE=1` and do not trust single passes. |
| `NULLBLOOD_FREE=1` | No limit from the screen: as many pictures as the GPU can draw. Not for a normal run. |
| `NULLBLOOD_LOSE=lost`, `abort`, `crash` or `hang` | A loss after 2 s, to test the end. |

## What a friend does to open it

There is no paid account of Apple, so the program has no signature of a known developer. Each player must allow it one time.

**Mac** (macOS 15 or later, Apple silicon):
1. Open `Nullblood-mac.zip`. Move `Nullblood` to Applications.
2. Open it. macOS says that it cannot check the program. Select Done.
3. Open System Settings, then Privacy & Security. Go down to "Nullblood was blocked" and select Open Anyway.

**Linux** (x86-64, glibc 2.39 or later, a Vulkan driver): unpack `Nullblood-linux.tar.gz` and double-click `Nullblood.desktop` in the folder. Some file managers start no programs, for example that of Omarchy: there, run `./nullblood` in a terminal. On a Steam Deck, add the file `nullblood` to Steam as a game that is not from Steam.

## Speed

A run of 9 s for each game with a robot as the player, on Linux with an RTX 3080, 2026-12-28. No other program used the card.

| Screen | Games | p50 | p99, the worst | Late pictures, the worst |
| --- | --- | --- | --- | --- |
| Full screen, 2560 × 1440, 144 Hz | the 13 of the gallery | 6.94 ms | 7.04 ms | 5 of about 1,200 |
| gamescope, 1280 × 800, 60 Hz | 10 of them, and Heartstitch | 16.67 ms | 16.82 ms | 2 of about 520 |

### Slumberfell and Heartstitch at full screen, quality 2

2026-12-28, source `5a913a4f`, one run each, the game alone on the GPU. Times are p50 / p99 in milliseconds. The places are the title, the first flight, and three fixed cameras (`tune photo`).

**Linux**, RTX 3080, 2560 × 1440, 144 Hz (6.94 ms), 3D picture 2560 × 1440.

| Place | Picture | Late | GPU |
| --- | --- | --- | --- |
| Slumberfell, title (with the start) | 6.94 / 12.02 | 6 of 434 | 5.22 / 6.64 |
| Slumberfell, first flight | 6.94 / 7.04 | 0 of 908 | 5.38 / 6.55 |
| Slumberfell, meadow | 6.94 / 7.07 | 0 of 329 | 4.67 / 5.64 |
| Slumberfell, trees | 6.94 / 6.99 | 0 of 329 | 4.71 / 5.62 |
| Slumberfell, night lake | 6.94 / 7.01 | 0 of 329 | 4.43 / 5.18 |
| Slumberfell, fight (`--seed 79`) | 6.94 / 7.01 | 0 of 950 | 4.78 / 5.69 |
| Heartstitch, play | 6.94 / 7.02 | 0 of 1,299 | 1.96 / 2.71 |

The same computer on 2026-12-29 with source `1c0c8165` (new sky, needle, leaves and stone; Blood 0.0.26), one run each:

| Place | Picture | Late | GPU |
| --- | --- | --- | --- |
| Slumberfell, title (with the start) | 6.94 / 12.24 | 6 of 418 | 5.18 / 26.91 |
| Slumberfell, first flight | 6.94 / 7.04 | 0 of 908 | 5.12 / 6.30 |
| Slumberfell, flight, camera in motion | 6.94 / 7.08 | 0 of 913 | 5.17 / 6.35 |
| Slumberfell, debug menu open | 6.95 / 7.05 | 0 of 201 | 5.13 / 5.89 |
| Heartstitch, play | 6.94 / 7.01 | 0 of 1,299 | 1.91 / 2.26 |

**Targets on the RTX 3080:** high holds 144 Hz, so its GPU p99 stays below 6.94 ms. Ultra uses 11 ms of GPU time or less. It does not have to hold 144 Hz.

The last measurement of 2026-12-29, source `e75758cc` (batch 1: new trees, bay, waterfall, mirror in the lake at ultra), one run for each group. The highest temperature was 65 °C.

| Quality, place | Picture | Late | GPU |
| --- | --- | --- | --- |
| Ultra, start and first flight | 8.04 / 9.31 | 2 of 600 | 7.98 / 9.00 |
| Ultra, camp | 6.94 / 7.04 | 0 of 243 | 6.87 / 7.58 |
| Ultra, wood | 6.94 / 7.05 | 0 of 243 | 5.57 / 6.65 |
| Ultra, pier | 6.94 / 7.06 | 0 of 243 | 5.57 / 6.74 |
| Ultra, lake with the giant | 6.94 / 7.11 | 0 of 200 | 5.60 / 6.96 |
| Ultra, lake at noon | 6.94 / 7.05 | 0 of 200 | 5.57 / 6.44 |
| Ultra, lake at night | 7.17 / 9.21 | 0 of 192 | 7.12 / 7.96 |
| Ultra, debug menu open at night | 7.15 / 9.13 | 1 of 260 | 7.12 / 7.43 |
| Ultra, after "Reload now" | 6.95 / 53.10 | 7 of 150 | 6.74 / 50.99 |
| High, road to the bell | 6.94 / 7.02 | 0 of 243 | 4.59 / 5.36 |
| High, along the road | 6.94 / 7.05 | 0 of 493 | 4.76 / 5.55 |
| High, in the bell | 6.94 / 7.04 | 0 of 243 | 4.66 / 5.49 |
| High, waterfall from the front | 6.94 / 7.01 | 0 of 243 | 4.42 / 5.20 |
| High, waterfall from the stairs | 6.94 / 7.04 | 0 of 243 | 4.21 / 5.02 |

High holds 144 Hz in all these views. Ultra does not hold 144 Hz in the first flight (about 124 Hz) and at the lake at night (about 139 Hz, also with the menu open). In the other views of the table it does, but not directly after "Reload now".

A jump of the camera to a new place is not in the table. The first jump after the start had 7 to 11 late frames, the slowest 88 ms. "Copy settings" of the debug menu is not tested there.

**Known point: slow frames at the start.** Slumberfell has 6 or 7 late frames in its first seconds, the slowest 101 ms. After the start, one frame was late in 29 seconds, when the menu closed. The probable cause is work that occurs one time: the first copy of the textures to the GPU, and the bake of the detail textures and the land maps. The evidence is the first part of the run: the GPU total is 9.2 ms on average, but its passes add up to 5.2 ms. So most of the extra time is outside the passes. This is not proved.

The card lowers its clock when it has time: 1,970 MHz in Slumberfell, about 600 MHz in Heartstitch. So the 1.96 ms of Heartstitch are not its best time.

**Mac**, M3 Max, 3024 × 1898, 120 Hz (8.33 ms). Quality 2 has a limit of 2560 × 1440 pixels for the 3D picture, here 2424 × 1521.

| Place | Picture | Late |
| --- | --- | --- |
| Slumberfell, title | 8.34 / 16.01 | 6 of 364 |
| Slumberfell, first flight | 8.34 / 16.69 | 50 of 707 |
| Slumberfell, meadow | 8.33 / 8.66 | 0 of 274 |
| Slumberfell, trees | 8.33 / 8.83 | 1 of 273 |
| Slumberfell, night lake | 8.33 / 8.51 | 0 of 274 |
| Slumberfell, fight | 8.34 / 8.55 | 3 of 788 |
| Heartstitch, play | 8.33 / 8.54 | 0 of 1,082 |

At quality 3 the Mac draws 3024 × 1898 in 3D, and Slumberfell then runs at 60 Hz (16.67 / 16.77 in the flight).

`gpuMs` on the Mac has a wait for the screen in it, so it is not the work of the GPU. Use `NULLBLOOD_FREE=1` there.

The Mac with `NULLBLOOD_FREE=1`, so with no limit from the screen (2026-12-29, the same source of the games, one run each). The picture time is then the time of the GPU.

| Place | GPU, quality 2 (2424 × 1521) | GPU, quality 3 (3024 × 1898) |
| --- | --- | --- |
| Slumberfell, title | 10.00 / 16.50 | 12.72 / 17.25 |
| Slumberfell, first flight | 8.25 / 10.56 | 10.20 / 12.68 |
| Slumberfell, meadow | 8.08 / 9.63 | 10.65 / 12.85 |
| Slumberfell, trees | 8.67 / 10.17 | 11.98 / 12.83 |
| Slumberfell, night lake | 7.80 / 9.92 | 9.99 / 11.92 |
| Slumberfell, fight | 10.22 / 12.30 | 10.84 / 11.78 |
| Heartstitch, play | 1.62 / 2.21 | not measured |

These times are not exact: other jobs loaded the processor. The fight at quality 2 kept 120 Hz with the screen limit, but it needs 10.22 ms here. So take them as the high side. At quality 2 there is almost no time free at 120 Hz. At quality 3 about 4 to 6 ms are free at 60 Hz, and about 4 ms at p99 (not at the title).

On NVIDIA with Linux, the dense meshes (Slumberfell, Marble) use direct draws, because indirect ones stop the GPU (`docs/research/nvidia-linux.md`). **Nothing is verified on a Steam Deck.**

## Sound files

Linux has no decoder for `.m4a`, so `native/build` writes each one also as a WAV file (`name.m4a.wav`). Both systems load that file.

## Saves

One text file for each game, with the rules of `skills/nullblood/references/save.md`. Mac: `~/Library/Application Support/Nullblood/`. Linux: `~/.local/share/Nullblood/`. A save from before 2026-12-29 is in the folder `Ichor/` beside it. No program reads or changes that folder.

The debug menu keeps its values beside the saves, in `<game>.debug`, and `all.debug` says if it is on. Its pictures go to the same folder. A test with `--fresh`, `--play`, `--seed` or `--agent` does not read or write these files. With `--fresh`, "Reload now" starts the game at the title, because there is no save step.

## Files of other people

They are release files from GitHub, not in this repository. `native/get` puts them in `~/.cache/ichor/native` and stops when a hash is not equal to the one below. GitHub gives the same digests. `LICENSE` and `LICENSES.txt` go into each package.

| What | Version | License | Source | SHA-256 |
| --- | --- | --- | --- | --- |
| wgpu-native, Mac | 29.0.1.1 | MIT or Apache 2.0 | https://github.com/gfx-rs/wgpu-native | `a5797a37b1adf720bcd5dcffb291edbbd5b7b14be0a3874c28e6393a655a7a3e` |
| wgpu-native, Linux | 29.0.1.1 | MIT or Apache 2.0 | the same | `95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a` |
| SDL, Mac (dmg) | 3.4.22 | zlib | https://github.com/libsdl-org/SDL | `9f5e89a9280b25ed82fc74f647d56fc75e5aac10da3e79851db43c9725365231` |
| SDL, source for Linux | 3.4.22 | zlib | the same | `60311d7eb782ba4db8dcf29c01c25e04071973a464a31dd96016dcdbe3ec9427` |
