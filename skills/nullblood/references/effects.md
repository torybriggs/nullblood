# Fire, smoke, sparks, rain, snow, pictures and words in 3D

Contents: the frame, the ready effects, rain and snow, trails and beams, pictures from files, words in the world, your own effect, rules, the cost.

`nullblood.fx.Effects` draws all small things in the air of a 3D scene. There is no file and no shader in the game. Example: `games/labshelter`.
For small things in a 2D game use `Canvas` (`draw-2d.md`).

## The frame

Four calls. The first one is in `View.open`, and the others are in each `draw`.

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s)                       // one time, in `View.open`
let seconds = w.t.to_f32() * nullblood.DT
fx.begin(p.s, seconds, math.Vec3.new(0.8, 0.0, 0.3))                 // after the camera has its place; the last value is the wind
fx.fire(math.Vec3.new(0.0, 0.1, 0.0))                                // in each frame, while it burns
if w.t == 40 { fx.sparks(math.Vec3.new(1.0, 0.5, 0.0)) }             // one time
let air = fx.ready(mut g, mut p.s)                                   // before the scene draws
p.s.draw_extra(mut g, { mut _s, mut g, m => air.part(mut g, m) })
```

- Keep `fx` in the picture. `seconds` is the time of the game: a pause stops the fire, and a capture is always equal.
- A game with `draw_with` or `draw_post` gives the same closure as `extra`.
- An event that happens one time needs one call. Keep the number of the last event in the picture, as `seen` in `games/labshelter/view.blood`.

## The ready effects

| Call | When | What |
| --- | --- | --- |
| `fire(at, size, tint, smoke)` | each frame | Flames, embers, smoke and a glow. Size 1 is a camp fire of 1 m. `tint` makes a cold fire |
| `smoke(at, size, color)` | each frame | Smoke from a chimney |
| `mist(at, reach, high, amount, color)` | each frame | Low mist over an area |
| `magic(at, size, color)` | each frame | Stars that go around and up: a gift, a spell, a door |
| `sparks(at, way, size, floor)` | one time | Hot sparks that jump on the floor |
| `dust(at, size, color)` | one time | A step, a jump, a fall. Use the color of the ground |
| `splash(at, size, color, ring)` | one time | Drops, foam on the water and rings. From `size` 0.8 it also throws a low mist. `at` is on the water. `ring` false: no rings. Use it on the lake of a `Vale`, where `vale.ripples.add(at, 1.0, seconds)` makes rings that bend the mirror |
| `blast(at, size, floor)` | one time | A ball of fire with smoke, sparks and a flash |
| `leaves(at, size, color, way)` | one time | Leaves that jump up under a foot |

An effect gives no light to the scene. Put a lamp at a fire: `power: 7.0 * fx.flicker()`. Smoke, rain and snow take the light of the sun, of the sky
and of the first 6 lamps.

## Rain, snow and falling leaves

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s)
fx.expect_fall(mut g, mut p.s)          // in `View.open`
fx.begin(p.s, w.t.to_f32() * nullblood.DT, math.Vec3.new(1.5, 0.0, 0.0))
fx.shelter(mut g, { x, z => if x.abs() < 2.0 && z.abs() < 2.0 { 3.0 } else { 0.0 } })   // a roof of 4 m at the height 3
fx.fall(nullblood.fx.Fall { kind: .Rain, amount: 1.0 })
fx.fall(nullblood.fx.Fall { kind: .Leaves, amount: 0.3 })
let air = fx.ready(mut g, mut p.s)
p.s.draw_extra(mut g, { mut _s, mut g, m => air.part(mut g, m) })
```

- The weather goes with the camera: a box of 26 m. Call `fall` in each frame, for 3 kinds at most. Change `amount` slowly from 0 to start a rain.
- `expect_fall` makes the shaders at the start. Without it, the first drop makes them during play, and Safari stops the picture for about 0.5 s.
- `shelter(top)` gives the height of the highest thing at each place: the ground, the water or a roof. Rain makes rings there, and leaves lie there for
  some seconds. It asks only for new places when the camera moves. After a roof or a door moves, give `again: true`. Without the call the ground is at 0.
- The map has cells of 0.5 m, so the edge of a roof is not exact.
- `color` and `other` change the drops or the leaves: petals, ash, embers.
- For a wet or a white world change the materials and the fog too. Rain in a clear sky looks wrong.

## Trails and beams

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s)
fx.begin(p.s, w.t.to_f32() * nullblood.DT)
let gold = math.Vec4 { x: 6.0, y: 3.5, z: 1.0, w: 0.9 }
fx.trail(1, math.Vec3.new(w.x, 1.0, 0.0), nullblood.fx.Ribbon { wide: 0.1, color: gold, life: 0.6, shine: 1.0 })     // behind the thing number 1
fx.ribbon([math.Vec3.ZERO, math.Vec3.new(1.0, 1.0, 0.0), math.Vec3.new(2.0, 0.0, 0.0)], nullblood.fx.Ribbon { color: gold, end: gold })
let _ = fx.ready(mut g, mut p.s)
```

`trail` needs one call in each frame. `ribbon` goes through points for one frame: a beam, a rope of light, the arc of a jump. `face: math.Vec3.Y` puts it
on the ground.

## Pictures from files, and flip-books

`Effects.open(mut g, mut s, room: 4, side: 256)` keeps room for 4 pictures. In `View.open`, `let coin = fx.picture(mut g, "coin.png", 4, 2)` reads a
picture with 4 columns and 2 rows from `assets/`. Then `fx.sprite(nullblood.fx.Sprite { cell: coin, at, size: 0.4, frame: 3.5 })` shows it in the world.
The same `coin` is a `cell` of your own `Puff`: it plays its pictures one time in its life.

## Words in the world

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s)
fx.begin(p.s, w.t.to_f32() * nullblood.DT)
p.c.begin(g, nullblood.r2d.Camera {})
fx.words(mut g, mut p.c, "+10", nullblood.fx.Sign { at: math.Vec3.new(0.0, 2.0, 0.0), size: 0.4 })                                 // looks at the camera
fx.words(mut g, mut p.c, "The Dry Fire", nullblood.fx.Sign { at: math.Vec3.new(0.0, 1.8, 1.9), turn: .Some(math.Quat.IDENTITY) })   // on a board
let _ = fx.ready(mut g, mut p.s)
p.c.end_over(mut g)
```

The canvas has the letters, so call `words` after `canvas.begin`. The words are sharp at each distance, and things in front hide them.

## Your own effect

Start from a recipe and change it. `flow` is for each frame, with a rate for each second. `burst` is for one time.

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s)
fx.begin(p.s, w.t.to_f32() * nullblood.DT)
let ash = nullblood.fx.Puff { life: 4.0, lift: 0.2, spin: 2.0, cell: nullblood.fx.LEAF, ..nullblood.fx.embers() }
fx.flow(ash, nullblood.fx.Source { at: math.Vec3.Y, reach: math.Vec3.new(2.0, 0.1, 2.0) }, 12.0)
if w.t == 40 { fx.burst(nullblood.fx.dust_cloud(), nullblood.fx.Source { at: math.Vec3.ZERO, tint: math.Vec3.new(0.8, 0.3, 0.2) }, 20) }
let _ = fx.ready(mut g, mut p.s)
```

- Recipes: `flames`, `embers`, `fumes`, `dust_cloud`, `spark`, `drops`. Cells: `SOFT`, `LINE`, `DROP`, `RING`, `STAR`, `FLAKE`, `LEAF`, `LONG_LEAF`, and
  the flip-books `SMOKE` and `FLAME`. The fields are in `engine/fx/puff.blood`.
- A thing keeps only its birth, and a formula gives its place. So a fire burns in the first frame. The things do not hit walls: only the `floor`.
- `shine: 1.0` adds light, and its color can be above 1. `lit: 1.0` takes the light and the shadow of the scene.

## Rules

- **Draw calls in one order:** give the calls of each frame in the same order. The order selects the random numbers.
- **6,000 things at one time.** What you add after that does not show, also when it is near. Rain, snow and leaves do not count.
- **Soft edges** come from the depth of the scene at quality 2 and 3. At quality 0 and 1 a thing has a soft edge only at the `floor` of its source.
  Give a large `Sprite` near the ground its `floor` too, or the ground cuts the glow with a straight line.
- **A thing near the camera fades** in the last meter. That is too late for a large glow: the camera is then in it, and it covers the picture.
  Give such a `Sprite` its `near`: it fades when the camera is nearer than this. Still keep a glow small and low when a hero stands in it.
- Effects draw after the glass and the smoothing. So glass in front of a fire does not cover it.

- **Less motion and small devices need no code.** At quality 1 there are 25% fewer things, and at quality 0 half. A player who wants less motion
  (`gpu.motion` is 0) gets 40% of them. Your own flash or shake must still read `gpu.motion`.

## Cost

Measured in `labshelter` on a MacBook M3 Max in Chrome, with the GPU alone. The phone cost is not verified.

| Extra GPU time | 2560×1440, quality 2 | 764×1160, quality 1 |
| --- | --- | --- |
| The empty pass after TAA | 0.09 ms | none, there is no such pass |
| Fire, smoke, mist and moths | 0.26 ms | 0.01 ms |
| The same with 9,000 drops | 0.30 ms | 0.06 ms |
| The same with 9,000 flakes | 0.28 ms | not measured |

The processor needs 0.2 to 0.3 ms for each frame, measured while other work used the processor. Rain, snow and leaves add nothing to it. A game without `Effects` pays nothing.
