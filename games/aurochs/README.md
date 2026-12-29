# Aurochs

A golden bull runs from the night to the last light. Herds sleep on the steppe. They wake when the bull comes near, and they follow. The number of animals that arrive is the score. 20,000 animals are in the simulation all the time.

## Play

Drag to the left or to the right anywhere, or use the arrow keys or A and D. The bull always runs. A run takes about 90 s.

- **The choice.** Nine herds sleep at the sides of the way, too far to wake from the straight line. A shallow curve wakes them. A deep detour costs too much time, and the night comes.
- **No touch.** The bull turns back to the light in about 2 s, so one wrong drag does not end a run.
- **The number.** It counts all animals that run. When 90 or more wake in half a second, the number jumps, a gold "+N" comes below it, and a horn answers.
- **The night.** It starts 200 m behind. After 700 m of the way it is never more than 120 m behind. An animal in it becomes stone.
- **The end.** The herd runs past the bull at the light, and each animal counts. Then the camera turns from the night to the sun, and the herd gathers.
- **Medals.** Gold: 17,500 animals. Silver: 14,000. Bronze: 8,000. Three seeds with test guests: no steering 1,400 to 1,500; blind weaving 10,800 to 15,600; a careful guest who reacts after 0.3 s 17,800 to 18,300.

## Files

| File | Owns |
| --- | --- |
| `world.blood` | Rules, herds on the way, state |
| `herd.blood` | The simulation of the herd: sort, push, flow, steering |
| `flock.blood` | Which animal gets which shape, and the lists for the GPU |
| `beast.blood` | The shapes of an animal and its gait |
| `coat.blood` | The surface of the animals, and the dust |
| `grass.blood`, `press.blood` | The blades, and where the herd put them down |
| `night.blood` | The night and the stars in the sky |
| `camera.blood`, `voice.blood`, `words.blood` | Camera, sound, text |
| `view.blood` | The order of a picture, and its light |

The land is `engine/land`: one function gives the height in the simulation, in the shader and in the JavaScript rival. There are no tiles to load.

## Test

```sh
blood test --engine native games/aurochs
tools/play aurochs --headless --script games/aurochs/plays/win.play     # wins
tools/play aurochs --headless --script games/aurochs/plays/night.play   # loses
bench/herd/run           # the herd in Blood against two JavaScript files, in Node
tools/score S8           # the benchmark: knob `bench` 1 is 20,000 animals, 2 is 100,000
```

The benchmark starts one dense crowd at full speed. `bench/scenes/s8.js` has the same 32-bit numbers and gives the same digest. `bench/scenes/s8_fast.js` uses 64-bit numbers. It is faster, so the comparison uses it.

## Measured

On the Mac, GPU alone, other programs in use (load 13 to 16), fixed picture size (`pace=0`), on 2026-12-28. No number is from a real phone.

| What | p50 / p99 / max |
| --- | --- |
| GPU, `phone-large`, quality 1 | 1.73 / 2.28 / 2.39 ms |
| GPU, `phone`, quality 1 | 1.30 / 1.77 / 2.94 ms |
| GPU, 1440p, quality 2, three runs of 1,700 ticks | 3.84 to 4.25 / 7.44 to 7.75 / 12.2 to 13.9 ms |
| Processor for one step and one picture at 1440p, without the first tick, maximum | 2.1 ms |

- An earlier run of 900 pictures at 1440p had a GPU p99 of 9.25 ms.
- **The longest frame is a miss.** Each run at 1440p has three or four frames of 24 to 40 ms (limit 16.7). They come at other ticks in each run. The processor needs its usual 1.5 ms in them, and the rest is the wait for the GPU. Drawn again, five of the slowest ticks need 2.3 to 3.0 ms for the scene. So no part of the game causes them. The cause is not known. Repeat it with `tools/gpu node bench/herd/frames.mjs 1700`.
