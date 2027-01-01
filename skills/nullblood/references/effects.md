# Platelet: fire, smoke, sparks, rain, snow, pictures and words in 3D, and small things in 2D

Contents: the frame, the ready effects, rain and snow, trails and beams, pictures from files, words in the world, your own effect, things that hit and whirl, a 2D game, rules, the cost.

Platelet is the particle system of Nullblood. In 3D its type is `nullblood.fx.Effects`: it draws all small things in the air of a scene. The GPU makes
each thing and puts all of them in one order, so smoke, sparks, words and trails cover each other correctly. There is no file and no shader in the game. Example: `games/labshelter`.
A 2D game uses `Flat`, with the same words: "In a 2D game" below.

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
| `smoke(at, size, color, thick, sun)` | each frame | Smoke from a chimney. `thick` 3 is a column that nobody can look through. Give `s.sun.to` as `sun` for a low sun: the column gets a warm side and a dark side |
| `mist(at, reach, high, amount, color)` | each frame | Low mist over an area |
| `magic(at, size, color)` | each frame | Stars that go around and up: a gift, a spell, a door |
| `sparks(at, way, size, floor)` | one time | Hot sparks that jump on the floor |
| `hit(at, way, size, color, floor)` | one time | A bullet or a blade hits stone: a flash, a jet of dust, chips and some sparks. `way` goes away from the surface. Draw the mark on the stone yourself |
| `firework(at, size, color, other)` | one time | A rocket opens: stars with trails that bend down, lines in the color `other`, glitter, and white lights at the end. Size 1 is about 20 m wide |
| `dust(at, size, color)` | one time | A step, a jump, a fall. Use the color of the ground |
| `splash(at, size, color, ring)` | one time | A crown, a jet, drops, foam on the water and rings. From `size` 0.8 it also throws a low mist. `at` is on the water. `ring` false: no rings. Use it on the lake of a `Vale`, where `vale.ripples.add(at, 1.0, seconds)` makes rings that bend the mirror |
| `blast(at, size, floor, earth)` | one time | A flash, a ball of fire, black smoke with arms, and sparks. With a `floor` also dust along the ground and pieces of earth in the color `earth`. Draw the burnt ground yourself |
| `leaves(at, size, color, way)` | one time | Leaves that jump up under a foot |

**Which effects use a `pool`** (see [Things that hit](#things-that-hit-whirl-and-make-others)): `sparks`, `hit` and `blast`. With a `pool`, chips and earth hit the solids and come to rest, and the
large sparks break into small ones at their first hit. Without one, the same pieces fly by a formula and jump on the `floor`. All other effects are the same with and without it.
`fx.hot(puff)` makes such a spark for your own `burst`.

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

**A trail behind each small thing** is a field of its `Puff`, for a firework, a fountain of sparks or a comet:

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s)
fx.begin(p.s, w.t.to_f32() * nullblood.DT)
let star = nullblood.fx.Puff { cell: nullblood.fx.SOFT, life: 1.7, size: [0.1, 0.07, 0.03], lift: -5.0, trail: 0.4, ..nullblood.fx.spark() }
if w.t == 40 { fx.burst(star, nullblood.fx.Source { at: math.Vec3.Y.scale(6.0), floor: 0.0 }, 200) }
let _ = fx.ready(mut g, mut p.s)
```

- `trail` is the seconds of its way that stay visible. `bends` is the number of straight parts, 2 to 16: 8 is good for a curve, and 4 for a short trail.
- The line starts as wide as the thing, in its color of now. It gets thin and clear to its end.
- **Its cost:** each bend takes the place of one thing in the list. 200 stars with 8 bends are 1,800 things. Quality 0 and 1 have half of the bends.
- The trail goes away with its thing. So let the thing get small or clear at the end of its life.
- A formula gives the trail, so it is right in the first frame, in a flow and after a pause. When the wind changes, the line goes smoothly from the birth
  to the thing, and it is not the exact old way.
- A thing that keeps its place (the next parts) has no trail, and a child has none: the game stops with a message. Rain, snow and leaves have none too.
- `streak` is cheaper, but it is straight. Use it for short sparks.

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

- Recipes: `flames`, `embers`, `fumes`, `dust_cloud`, `spark`, `drops`, `chips`. Cells: `SOFT`, `LINE`, `STREAK`, `DROP`, `RING`, `STAR`, `FLAKE`, `LEAF`, `LONG_LEAF`,
  the flip-books `SMOKE`, `FLAME`, `BALL` and `SPRAY`. The fields are in `engine/fx/puff.blood`.
- `peak` is the part of the life where the middle size and color are: 0.1 for a flash or dust, which start fast. `blink` makes glitter. `still` keeps one
  picture of a flip-book by chance. `tumble` turns a thing around its long axis: coins, paper, leaves.
- A thing keeps only its birth, and a formula gives its place. So a fire burns in the first frame, and a jump in time needs no care.
  Such a thing hits only the `floor`, with `bounce`. For walls, see [Things that hit](#things-that-hit-whirl-and-make-others).
- **Colors of fire.** The film curve makes a bright orange pale and pink. Give blue a value below 0: `(6.0, 2.1, -1.2)` is a strong orange, and
  `(3.0, 0.35, -0.5)` is red. `FLAME` and `BALL` have their heat in the picture: the hot places take the full color, and the cool places get red and dark.
- `streak` makes a line as long as the way in these seconds. Too long a `streak` makes a burst large at its birth, and then it gets smaller.
- **Solid pieces:** `CHIP` is stone, earth or brick, `SPLINTER` is wood, and `SHARD` is glass or ice. Each one has hard faces that take the sun and the lamps with
  `lit: 1.0`, and it gets one of 100 forms by chance. `spin` and `tumble` turn it. With `hits: .Jump` it comes to rest on the ground.
- `shine: 1.0` adds light, and its color can be above 1. `lit: 1.0` takes the light and the shadow of the scene.

## Things that hit, whirl and make others

A thing with one of the fields below keeps its place from step to step on the GPU. Give `Effects.open` a room for them: its last number, `pool`.

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s, 0, 512, 32768, 16384)          // the last number: 16,384 things that keep their place
fx.begin(p.s, w.t.to_f32() * nullblood.DT, math.Vec3.new(1.0, 0.0, 0.0))
fx.solid(nullblood.fx.Solid { at: math.Vec3.Y, half: math.Vec3.new(0.5, 1.0, 0.5) })                        // in each frame: a box
fx.solid(nullblood.fx.Solid { at: math.Vec3.new(3.0, 1.0, 0.0), round: 1.0 })                               // a ball
fx.pull(math.Vec3.new(0.0, 2.0, 4.0), 30.0, 5.0)                                                            // in each frame: a point that pulls
let dust = fx.child(nullblood.fx.dust_cloud(), 2, 0.0, true)                     // two puffs of dust at the first hit
let chip = nullblood.fx.Puff { hits: .Jump, bounce: 0.4, child: dust, ..nullblood.fx.spark() }
if w.t == 40 { fx.burst(chip, nullblood.fx.Source { at: math.Vec3.new(0.0, 3.0, 0.0), floor: 0.0 }, 40) }
let smoke = nullblood.fx.Puff { noise: 0.9, hits: .Jump, grip: 0.0, ..nullblood.fx.fumes() }                // smoke that goes around things
fx.flow(smoke, nullblood.fx.Source { at: math.Vec3.new(3.0, 0.1, 0.0), floor: 0.0 }, 40.0)
let _ = fx.ready(mut g, mut p.s)
```

| Field | What |
| --- | --- |
| `noise`, `grain` | Small whirls of the air, in meters for each second, and their size in meters. Smoke, dust in the sun, a swarm |
| `whirl` | The air turns around the line through the source along its `way`: a storm of dust, a drain. In radians for each second |
| `pulled` | How much each `fx.pull(at, power, reach)` takes it. A `power` below 0 pushes. 8 pulls at most |
| `hits` | `.Jump` keeps the part `bounce` of its speed. `.Stay` stops there. `.End` ends there. `.Through` is the default |
| `grip` | The part of its speed along the surface that a hit takes away. 0 for smoke |
| `child` | `fx.child(puff, count, speed, hit)`: what each one makes at its end, or at its first hit. `speed` is the part of the speed that they take with them |

- **What they hit:** the `floor` of the source, the heights of `shelter`, and each `Solid` of this frame, 16 at most. With a `half` and a `round` a solid is a
  round box, with only `round` a ball, and with one `half` a rod. `turn` turns it. Things do not hit each other.
- **A solid that moves** pushes things out of its way, but it gives them no speed. A thing that goes more than the thickness of a wall in 1/60 s goes through it.
- **Children** can have children, and no more than that. Call `fx.child` in each frame, before the puff that uses it.
- **The game never reads a particle.** A hit that changes the rules needs its own ray or body.
- **After a jump in time or a rewind**, these things are gone until their next birth. Things without these fields come back.
- **The room:** a thing, and each child that it can make, has a place for its whole life. 40 chips with 2 puffs of dust need 120. With too little room, the newest
  calls do not show, and the tab "Speed" of the debug menu counts them. Each place needs 64 bytes of the GPU. With no `pool` there is no cost.

## Things that hold a form

A sign that builds itself, a figure that turns to dust, a swarm that closes after a hit: each thing has a place of its own, and it always comes back to it.
Give `Effects.open` room for the things (`pool`) and for the places (`forms`), send the places with `fx.form`, and give the `Puff` a `home`.

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s, 0, 512, 32768, 2048, nullblood.fx.forms(600))     // 2,048 things that keep their place, and room for 600 places
let ring: Vec<nullblood.fx.Home> = []
for i in 0..600 {
    let a = i.to_f32() * 0.0105
    ring.push(nullblood.fx.Home { at: math.Vec3.new(a.cos(), 1.5 + a.sin(), 0.0), tint: math.Vec3.new(1.0, 0.7, 0.2), late: i.to_f32() / 600.0 })
}
fx.form(mut g, ring)                                                             // one time, or in each frame for a form that moves
fx.begin(p.s, w.t.to_f32() * nullblood.DT)
let scale = nullblood.fx.Puff { cell: nullblood.fx.METAL_PLATE, life: 600.0, vary: 0.0, size: [0.03, 0.03, 0.03], lit: 1.0, home: 6.0, noise: 1.5, pulled: 1.0, tumble: 3.0, ..nullblood.fx.Puff {} }
if w.t == 40 { fx.burst(scale, nullblood.fx.Source { at: math.Vec3.Y, reach: math.Vec3.new(3.0, 1.0, 3.0) }, 600) }
if w.t > 200 && w.t < 210 { fx.pull(math.Vec3.new(1.0, 1.5, 0.0), -60.0, 0.6) }   // a push tears the ring, and the ring heals
let _ = fx.ready(mut g, mut p.s)
```

- **`home`** is how fast a thing goes to its place: 3 is slow, 6 takes about a second, 12 is a snap. `noise` and `whirl` move it only while it is away, and it has
  its `lift` only until it starts to go there. A strong wind holds it a little off its place.
- **A `Home`** has `at`, and if you want `size`, `tint` and `late`, the seconds that its thing waits after its birth: so a form grows from one end to the other.
  For a plate it also has `normal` and `up` (how the plate lies), `metal`, and `under`: how dark its upper end is below the next one, as on a fish.
- **The first thing gets the first place.** With more things than places, they share them from the first one on. With fewer, the last places stay empty.
  With another number of places, most things change their places, so they all fly. To let a form go, push it. An empty list does not do it.
- **A form that moves:** call `fx.form` in each frame. The things follow, and a quick move leaves a tail. That sends 32 bytes for each place to the GPU.
- **A figure that turns to dust:** `Source { lies: true }` starts the things at their places. Then use the same things with a strong `fx.pull`, or put them in a
  wind with a `burst` that has no `home`.
- **After a jump in time or a rewind** the things are gone, as all things that keep their place. Call `burst` again, with `lies: true` if the form was ready.
- **A form has no holes:** quality and less motion do not take things from it. For a small device, send fewer places.
- **With `hits`:** `.Jump` bounces it from the ground and the solids, and then it goes home. With `.Stay` it stays where it lands.
- With no `pool` or no places, the game stops and says what is missing. A `child` has no `home`, and 2D has no forms.

### Plates: coins, scales, confetti, petals

`PLATE` and `METAL_PLATE` are thin round plates. They need no form. Give `Effects.open` the `parts` of `plates()`, or of `forms(600)` if the game has a form too:

```blood draw
let fx = nullblood.fx.Effects.open(mut g, mut p.s, 0, 512, 32768, 0, nullblood.fx.plates())     // the last value
fx.begin(p.s, w.t.to_f32() * nullblood.DT)
let coin = nullblood.fx.Puff { cell: nullblood.fx.METAL_PLATE, size: [0.06, 0.06, 0.06], life: 3.0, speed: 3.0, lift: -9.8, bounce: 0.4, tumble: 9.0, lit: 1.0, ..nullblood.fx.Puff {} }
if w.t == 40 { fx.burst(coin, nullblood.fx.Source { at: math.Vec3.Y, floor: 0.0, tint: math.Vec3.new(1.0, 0.7, 0.2) }, 60) }
let _ = fx.ready(mut g, mut p.s)
```

- Use `lit: 1.0`. `tumble` turns them in the air, and `spin` does nothing. `back` is the color of the other side.
- The metal mirrors the sky of the scene and its first 6 lamps, and a lamp with a large `radius` is a large window in it.

### What happens without `forms` or `plates`

A game that calls none of them does not download their code. If it uses the thing and forgets the call, it stops, and the message names the call:

| The game uses | Without | The message says |
| --- | --- | --- |
| `fx.form` | room in `forms` | how many places the form has, how many have room, and to give more with `forms` |
| a `Puff` with `home` | `forms`, or no `fx.form` before it | to give `forms(600)` and to call `Effects.form` first |
| `PLATE` or `METAL_PLATE` | `plates` and `forms` | to give `plates()` or `forms(600)` |

## In a 2D game

`nullblood.fx.Flat` draws coins, flames, dust, sparks, smoke, rain and confetti between the shapes of a `Canvas`. It has the same `Puff`, `Source`, `flow`
and `burst` as above. The GPU moves each thing, so a game has no list of sparks and no step for them. Example: `games/labflat`, and a small game: `games/knell`.

```blood draw
let air = nullblood.fx.Flat.open(mut g, mut p.c)                                  // one time, in `View.open`, after `Canvas.open`
p.c.begin(g, nullblood.r2d.Camera {})
air.begin(w.t.to_f32() * nullblood.DT, nullblood.phys.xy(20.0, 0.0))              // in each frame, before the calls; the last value is the wind
air.engine(w.x, 0.0, nullblood.phys.xy(0.0, -1.0), 40.0)                          // in each frame, while it burns
if w.t == 40 { air.coins(w.x, 10.0, 60.0, 0.0) }                                  // one time
air.draw(mut p.c, mut g)                                                          // here: in front of what you drew before, behind what comes next
p.c.end(mut g)
```

| Call | When | What |
| --- | --- | --- |
| `coins(x, y, size, floor)` | one time | Coins that jump out of a chest, turn and glint. With `floor` they bounce and lie there |
| `engine(x, y, way, size, tint)` | each frame | The flame of an engine or a rocket |
| `dust(x, y, size, side, color)` | one time | A step, a jump, a landing. `side` -1 goes left, 1 right, 0 both, and `size` is how far. Use the color of the ground |
| `sparks(x, y, size, way, floor)` | one time | A hit, a cut, a grind |
| `smoke(x, y, size, color)` | each frame | A chimney, a broken machine |
| `fire(x, y, size, tint, smoke)` | each frame | Flames with embers and smoke. `smoke: 0.0` for a torch |
| `rain(x, y, wide, high, size, amount, ground, color)` | each frame | Rain in a box. Give it the view and some more at the sides. It leans with the wind |
| `confetti(x, y, size, way, floor)` | one time | Paper in six colors, for a win |

- **`size` is about the height of the whole effect**, in units of the canvas. In your own `Source`, `size` is the number of units for 1 m of the recipe.
  It scales the speed and the fall too.
- **Behind the hero and in front:** `air.on(1)` puts the next calls in a second set, and `air.draw(mut c, mut g, 1)` draws it at another place. Draw each set one time in a frame.
- **In the HUD:** `air.hud()`, then the calls in points, as in `Canvas.hud`. A `draw` after `c.hud()` shows them. Up is still up on the screen. `hud` and `on` count until the next `begin`.
- **The order is the order of the calls.** `draw` obeys the layer, the parallax, `clip`, a `group` that fades, and `push`. A `push` around `draw` moves all
  things of the set, also the old ones. A `push` around `air.sparks(..)` does nothing: give the place in the world. So sparks stay where they were born, and that is what you want.
- **Your own pictures:** `let gem = air.picture(sprite)` in `open` takes a sprite of the atlas, and `air.picture(sheet, 4, 2)` a flip-book that plays one time in a life. Use it as `cell`.
- **Pixel art:** `Flat.open(mut g, mut c, 2.0)` when one pixel of the art is 2 units. All edges are then hard and lie on that grid.
- `BALL`, `SPRAY`, `STREAK`, `CHIP`, `SPLINTER`, `SHARD`, `PLATE` and `METAL_PLATE` are for 3D only. `spark()` uses `STREAK`, so a 2D game sets `cell: LINE`.
  `chips()` uses `CHIP`: set a cell of your own there, as `air.picture(stone)`.
- `trail` and `bends` work as in 3D. In pixel art the line has the hard squares of the grid.
- `COIN`, `PAPER` and `GLINT` are cells for 2D only. With `tumble` a thing turns as a coin does.
- `lit: 1.0` takes the lamps and the sun of the canvas. The HUD has no lamps, so it does nothing there. `soft` does nothing in 2D.
- A `Puff` with `noise`, `whirl`, `pulled`, `home`, `hits` or `child` stops a 2D game with a message: 2D has no things with state. Things do not hit walls or tiles: only the `floor`. For a spark that lands on a platform, keep your own list.

## Rules

- **One `Effects` or `Flat` for each region:** it keeps its GPU memory until you call `fx.close(mut g)` or `air.close(mut g)`. The call takes the value,
  so nobody can draw with it after that. Do not draw again with an `Air` that you kept.
- **Calls in one order:** give the calls of each frame in the same order. The order selects the random numbers.
- **32,768 things at one time.** What you add after that does not show. The last number of `Effects.open(mut g, mut s, 0, 512, 100000)` gives
  another room, up to 1,048,576, and each thing needs 120 bytes of the GPU. The tab "Speed" of the debug menu shows how many have no room. Rain, snow
  and falling leaves do not count.
- **One scene for each `ready`.** Draw the scene one time with its answer. A second camera in the same scene (`Eye`) is no problem.
  A frame with `ready` and no draw loses the things that keep a state: they start again at their source.
- **Soft edges** come from the depth of the scene at quality 2 and 3. At quality 0 and 1 a thing has a soft edge only at the `floor` of its source.
  Give a large `Sprite` near the ground its `floor` too, or the ground cuts the glow with a straight line.
- **A thing near the camera fades** in the last meter. That is too late for a large glow: the camera is then in it, and it covers the picture.
  Give such a `Sprite` its `near`: it fades when the camera is nearer than this. Still keep a glow small and low when a hero stands in it.
- Effects draw after the glass and the smoothing. So glass in front of a fire does not cover it.

- **Less motion and small devices need no code.** At quality 1 there are 25% fewer things, and at quality 0 half. A player who wants less motion
  (`gpu.motion` is 0) gets 40% of them. Your own flash or shake must still read `gpu.motion`.

## Cost

The list of 100,000 things, with their places and their order, needs 0.08 ms of the GPU, and 1,000,000 need 1.1 ms. To draw them, as sparks of some
pixels at 960×600, needs 0.5 ms and 5.1 ms more. (MacBook M3 Max, Chrome, quality 2, median of 600 pictures, one run, with other work on the processor.)

Measured in `labshelter` on a MacBook M3 Max in Chrome, with the GPU alone: the median of 200 pictures, 3 rounds,
two runs, with other work on the processor. The phone cost is not verified.
`tools/gpu node games/labparticles/measure.mjs cost` measures it again.

| Extra GPU time | 2560×1440, quality 2 | 764×1160, quality 1 |
| --- | --- | --- |
| The empty pass after TAA | 0.08 ms | none, there is no such pass |
| Fire, a spell, mist, moths and a trail | 0.65 ms | 0.16 ms |
| The same with rain | 0.7 ms | 0.23 ms |
| The same with snow | 0.7 ms | 0.22 ms |

A full fight in `labparticles` (a blast, smoke, sparks, trails, dust) adds 1.2 ms at 2560×1440 and quality 2, and 3.1 ms at the flash of the blast. A large flash near the camera costs the most.

900,000 things that keep their place, with noise and a floor, need 0.2 ms of the GPU for a step, and 5,000 small solid chips at 2560×1440 need 0.3 ms.
The processor sends only the calls and not the things: 0.1 ms for a flow of 100,000 things, and 0.4 ms for 200 sources that move. Rain, snow and leaves add nothing to it. A game without `Effects` pays nothing.

`Flat` with 50,000 things from 200 sources that move, in `labflat` on the same computer and browser: the GPU needs 0.3 to 0.7 ms more at 1280×720, and the processor
0.1 ms more. `Flat` with one effect adds 18 to 20 KB to the download of a small game (gzip), and with all eight 25 KB. A game without it gets 0.2 KB for the place in the canvas.
