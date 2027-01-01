# Particles: the design and the targets

## The design

One description, and the engine selects the way. A game writes `Puff` (how a thing moves and looks) and `Source` (where it starts), and calls `flow` or `burst`.

| Way | When | Cost |
| --- | --- | --- |
| **Formula** | The default. The GPU gives each thing its place from its birth | No processor time for each thing, almost no memory, it can jump to each time |
| **State** | The thing hits the world, follows a noise field or makes others | Compute, a pool on the GPU |
| **Quad** | Words, sprites and ribbons that the game gives in each frame | The processor writes them |

**All three write the same record into one list, and one sort and one draw follow.** So smoke, fire, sparks and words keep their order. The sort uses the index
for equal depths, or they flicker. A 2D game uses the same ways in a `Canvas`, in the order of its calls and with no sort by depth.

Rules: a fixed step, so the same game gives the same picture on one device. The game never waits for the GPU, and its rules never read a particle.
At most 8 storage buffers in a stage, no subgroups, no wait for a readback. All shaders compile before the first picture.
A game that does not use a part does not pay for it. State has a defined start again after a jump in time, and a limit of steps for each frame.

## Targets

On a MacBook M3 Max with the GPU alone, if the row says nothing else. A phone number needs a phone. "Open" has no valid measurement yet.
P1 to P3 are from Chrome at quality 2: one run each, with other work on the processor. `games/labswarm` has the scenes.
P4 is from Chrome, 3 runs with 3 rounds each: `games/labparticles/measure.mjs fight`. P7 is from `measure.mjs first` on the Mac. Other work ran on the processor.

| | Target | Before | Now |
| --- | --- | --- | --- |
| P1 | 1,000,000 things with noise, drag and a floor: one step ≤ 1.0 ms GPU | 0.23 ms for a step with no noise and no floor | 0.18 ms, and 0.21 ms at 99 %. 900,000 to 950,000 things moved |
| P2 | 100,000 covering things in the right order: sort ≤ 1.0 ms GPU | not possible | 0.08 ms for the list, its places and its order. 1,000,000 need 1.1 ms |
| P3 | 200 sources with 50,000 things by formula: ≤ 0.5 ms of the processor for a frame | 6,000 things, 0.2 to 0.3 ms | 0.33 ms |
| P4 | A full fight (blast, smoke, sparks that hit, trails, dust, embers) ≤ 2.0 ms GPU at 2560 x 1440, quality 2 | not measured | Not reached in 2 or 3 pictures of 200, at the flash of the blast: 2.8 to 3.1 ms. Median 1.1 to 1.2 ms, and 1.4 to 1.6 ms at 95 %. The drawing costs the most |
| P5 | The same at phone size, quality 1: ≤ 3 ms GPU on a modern iPhone | not measured | open |
| P6 | A 2D game: 50,000 things ≤ 1.0 ms GPU and ≤ 0.2 ms of the processor. A small 2D game grows by ≤ 15 KB | no 2D | 0.3 to 0.7 ms and 0.1 ms. The download is not reached: the 2D starter grows by 18 to 20 KB with one effect |
| P7 | First use of each effect during play: no frame above 33 ms in WebKit | not measured | 28 ms at most in 4 visits with new shaders, and 29 ms in a visit with no effects. Not measured on a phone |
| P8 | Same seed and tick, same picture. No thing goes away without a count in the debug menu | the 6,001st goes away silently | the tab "Speed" of the debug menu counts them |

5,000 solid chips at 2560 x 1440 need 0.30 ms of the GPU. Each one is about 1 % of the height of the picture.

## What makes an effect look right

`games/labparticles` shows the effects, and its `sheets.mjs` makes the same pictures of each one again. These three things made the largest difference:

- **Heat in the picture.** A flame with one color looks like paper. The baked picture has the heat, and the color of each point comes from it.
- **Blue below 0.** The film curve makes a bright orange pale. A small negative blue keeps the color of fire.
- **Noise near the camera.** Where a pixel of the picture is larger than a pixel of the screen, noise gives the fine lumps and a torn edge. A second read of the same
  picture gave hard folds.

## Steps

| Step | What |
| --- | --- |
| **Must** | One sorted list on the GPU. No silent drops. Noise, whirl and pull. Hits with the floor, a height map and simple shapes. New things at an end or a hit. 2D. A gallery of 8 to 10 effects. Guide and tests |
| **Next, in this order** | Trails of each thing, sprites with less empty area, flip-books with motion, starts on a mesh or a figure, smoke with light from six sides |
| **Later** | Heat, distance fields, meshes as things, half resolution, a live editor page |

Gallery, first part: smoke column in low sun, camp fire, large blast, sparks that jump and make small sparks, fireworks, bullet hits on stone, a swarm that a
point pulls, water splash. In 2D: coin burst, engine flame, dust of a step. Second part: a figure that turns to dust, sword trail, lightning, leaves in gusts.

## Not a target now

- A live 3D fluid during play. Pictures that a fluid makes one time look near to it at a small part of the cost.
- A graph editor. A live page with controls that gives Blood code comes first.
- Light from particles into the global light.
