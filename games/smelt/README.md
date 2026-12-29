# Smelt

A 2D game in Blood on Nullblood. Each pixel is a cell of a real material: rock, earth, sand, water, oil, powder, fire, steam and molten gold. Hold a finger on the screen, and an ember burns above it. Burn a way down through the dark and bring the gold to five cold hearts. The pilot needs 29 to 60 s. A bot that does not know the way needs 50 to 99 s and wins each of 24 worlds. The target for a person is 60 to 90 s, and no person has been timed yet.

```sh
tools/play smelt --device phone --script '30 idle; 3300 auto' --shots 30,250,1000,1900,2700,3260   # the pilot
tools/shot smelt --tune bench=1 --frames 60,260 --out .build/storm.png                                      # the storm
node bench/smelt/careless.mjs 1 12 382 580                                                              # a player that does not know the way
node bench/smelt/rivals.mjs 1 600                                                                      # Blood, JavaScript and C, equal digests
tools/score S7                                                                                         # the score in the browser
blood test --engine native games/smelt
```

`auto` is the pilot. It finds a way without rock and burns along it. The knob `bench` starts the worst moment: 1 is 1024 × 1024 cells, 2 is 4096 × 1024.

## The rules read the cells

| Leg | Lock | Key |
| --- | --- | --- |
| 1 | earth | the ember burns it away |
| 2 | pockets of sand that fall into the way | burn them, or let them fall |
| 3 | water, which sets the gold | boil it, let it run off, or go around |
| 4 | a band of rock | a crack full of oil goes through it. Light it |
| 5 | a wall of rock | a keg of powder is in it. Light the fuse |

- A heart starts when 480 cells of gold are in it. The game counts them.
- A player cannot choose a wrong way: the ember also opens the lower rim, and the gold burns through the last earth near its mouth.
- After 10 s without more gold in the heart, glints show a way that works. Then the ember also starts to melt rock, slowly at first, so a player who only pushes gets through.
- The spring never stops, so no run is lost.

## Files

| File | Owner of |
| --- | --- |
| `matter.blood` | the materials: one row in a table for each rule. `bench/scenes/s7.js` has the same tables |
| `planes.blood` | the kernel on bit planes, 128 cells at a time: fall, slide, flow, heat, change, gas |
| `land.blood` | the land: one form (`Word`), the order of the kernel, and the chunks of 64 × 64 cells that sleep |
| `storm.blood` | the worst moment for the benchmark |
| `earth.blood` | the ground from the seed: the lane, the pockets, the hearts, the level pools |
| `world.blood` | the rules, the input, the camera and the state |
| `pilot.blood`, `plays/` | the pilot, and three stored runs that must start a heart or win |
| `picture.blood`, `shaders.blood` | the upload, the view, the words, and the paint of each material |
| `voice.blood` | the sound |

`engine/r2d/radiance.blood` makes the light: gold, fire and the ember emit it, and each cell can stop it.

## Rules for a change

- Motion is a swap of two cells with a fixed offset, so no grain is lost and the order in a row does not change the result.
- A chunk may sleep only when no cell in it can change. The test "sleep does not change one cell" compares with a land that never sleeps.
- A loose drop on a pool keeps nine chunks awake. So `Land.pool` fills each hollow to a level.
- WGSL refuses some names (for example `from`), and `blood check` does not see it. Take a capture after each change of a shader.
