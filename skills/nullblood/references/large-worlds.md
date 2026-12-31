# One large world

Contents: how far memory goes, work only near the player, keep only the changes, pictures and land, places that come and go, one large painting, ground made while you walk, test it.

You can walk from one end of a world to the other with no loading screen, and most games need no special system for it. Keep the whole world in
memory, and do the work of a tick and of a picture only near the player.

## How far memory goes

| World, all of it in memory | Start | Data | Graphics memory | What you notice |
| --- | ---: | ---: | ---: | --- |
| 2D, 1,000 screens of tiles, plants, lamps and animals | 0.1 s | 10 MB | 28 MB | nothing |
| 2D, 16,000 screens | 0.2 s | 34 MB | 28 MB | writing the save takes 9 ms of a frame |
| 2D, 64 pictures of 1024 x 1024 | 0.2 s | 9 MB | 284 MB | nothing on a laptop, but the page keeps as much again |
| 3D, 1 km wide, a mesh for each piece of land | 0.1 s | 50 MB | 68 MB | nothing |
| 3D, 4 km wide, the same | 0.9 s | 611 MB | 267 MB | nothing on a laptop, but a phone needs 11.5 s to open it |
| 3D, 2 km wide, with `nullblood.land` | 0.3 s | 84 MB | 143 MB | nothing |

So a 2D world of 1,000 screens needs nothing special, and neither does a 3D land of 1 km, or 2 km with `nullblood.land`.

We measured this on a fast laptop (Apple M3 Max, Safari's engine). A modern iPhone opened the 4 km world too, and a walk through it missed 2 frames of
361. But it took 11.5 seconds to open, and an older phone may close a page that uses this much memory. So open your largest world on a real phone
early. `/bench/` on the address of `tools/serve` has a button for it: "How large can a world be?".

## Work only near the player

Divide the world into parts of one screen, and put the things of a part next to each other in one list. Then no search is needed: the number of
the part gives you its things.

```blood items
const PART: f32 = 20.0                                             // one screen, in world units
const EACH: u32 = 6                                               // animals in one part

@derive(Copy)
struct Animal { x: f32, y: f32, vx: f32 = 1.0 }

struct Land { across: u32, down: u32, animals: Vec<Animal> }

/// The column or row that holds a place, from 0 to the last one.
priv fn part(at: f32, count: u32) -> u32 { std.f32.clamp((at / PART).floor(), 0.0, count.to_f32() - 1.0).to_u32() }

/// The columns and rows of the parts that touch a box around a place. The last ones are not included.
priv fn Land.near(l: Land, x: f32, y: f32, reach: f32) -> (u32, u32, u32, u32) {
    (part(x - reach, l.across), part(y - reach, l.down), part(x + reach, l.across) + 1, part(y + reach, l.down) + 1)
}

priv fn Land.tick(mut l: Land, x: f32, y: f32) {
    let (left, low, right, high) = l.near(x, y, 30.0)
    for row in low..high { for col in left..right {
        let first = ((row * l.across + col) * EACH).to_u64()
        for i in first..first + EACH.to_u64() { l.animals[i].x += l.animals[i].vx * nullblood.DT }
    } }
}

test "only the animals near the player move" {
    let l = Land { across: 10, down: 10, animals: Vec.filled<Animal>(600, Animal { x: 0.0, y: 0.0 }) }
    l.tick(10.0, 10.0)
    assert l.animals[0].x > 0.0 && l.animals[599].x == 0.0
}
```

- Use the place of the player to choose the parts, never the time or the speed of the device. The same keys then give the same run.
- Make `reach` larger than the largest screen. An animal that a player can see must not stand still.
- An animal stays in the list of its home part, so keep it close to home: turn it back after a few steps, and make `reach` larger by that distance.
  If it must walk far, move it to the list of its new part after all parts have moved. Else it can move twice in one tick, or stop in full view.
- Something far away that must still happen, such as a door that a switch opens, belongs in `World`, not in a part. You can also note when you left a
  part, and work out what happened when the player comes back.
- In the picture, use the same loop with `c.bounds()`. `Canvas.tiles` draws only what is in view. `sprite`, `crowd`, `light` and `block_rect` draw
  all that you give them, and only the first 64 lamps count.

## Keep only the changes

The seed or your level text makes the world again at each start. The save needs only what the player changed.

- One bit for each thing that can change is enough: a broken wall, an open chest. Put 32 of them in one `u32` and keep the list with `s.counts`.
  A bit has a meaning only in the world that it came from. So put the list inside `if s.version(..)`, give a changed world a new version, and check
  the length of the list after you read it.
- The engine looks at each saved number after each step, and writes the whole text again after a change, up to four times a second. On a laptop
  that takes 3 ms for 250,000 letters, 9 ms for 1 million and 24 ms for 4 million, so a large save costs you a frame before the browser runs out of room.
- A browser gives one site about 5 million letters for this, and some may count each letter twice. When it's full, the game goes on but the save doesn't.
  Stay below 1 million.

## Pictures and land

- One picture of 1024 x 1024 takes 4 MB on the graphics card, and the page keeps a second copy of about the same size. A few small pictures that
  repeat cost the same in a world of any size. A large picture of its own for each place is what fills a phone, long before the tiles do.
- Load the pictures that you always need in `View.open`. For pictures that come and go in play, use `nullblood.gfx.Shelf`, as in the next part, or
  `nullblood.gfx.Paintings` for a large one. Don't call `g.load_image` during play: the game stands still until that file is there.
- In 3D, a mesh for each piece of land is the simple way, and it's fine up to about 1 km. For more, use `nullblood.land`: it keeps one number for each
  square meter, and a land 2 km wide starts in a quarter of a second.
- A `Forest` draws every tree up to the horizon unless you set `forest.reach` in meters. Set it where the haze hides the trees. In a land 8 km wide,
  a reach of 1,500 m brought the picture from 8 ms down to 3 ms, and it looked the same.
- Something that code makes, such as a cliff or a statue, takes time in the frame that makes it. Make it in `open`, or in steps over many frames.

## Places that come and go

Some games have a few places that are each very full: a dozen large pictures, a million triangles, a minute of sound. One of them fits on a phone, and
three may not. Then load the next place while the player walks toward it, and free the last one when it's out of sight. Three things can come and go
like this, and each gives all of its memory back:

| What | Load | Is it there? | Free |
| --- | --- | --- | --- |
| Meshes and their groups | `s.open_zone()`, then give the zone to `s.mesh` | `s.zone_ready(zone)` | `s.free_zone(zone)` |
| Pictures | `shelf.load(mut g, file)` | `shelf.ready(layer)` | `shelf.free(layer)` |
| Sound files | `audio.file(name)` | `audio.ready(file)` | `audio.free(file)` |

```blood items
struct Room { zone: nullblood.r3d.Zone, picture: u32, made: u32 = 0, shown: bool = false }

/// The player comes near: ask for the picture. A shelf with no free layer gives `.None`, so open it with enough of them.
fn begin(mut s: nullblood.r3d.Scene, mut shelf: nullblood.gfx.Shelf, mut g: nullblood.gfx.Gpu) -> Option<Room> {
    let .Some(picture) = shelf.load(mut g, "cave.webp") else { return .None }
    .Some(Room { zone: s.open_zone(), picture })
}

/// In each `draw` after `shelf.update(mut g)`: make one of 20 rocks, then show all of them together.
fn work(mut r: Room, mut s: nullblood.r3d.Scene, shelf: nullblood.gfx.Shelf, look: nullblood.r3d.Look) {
    if r.made < 20 {
        let rock = s.mesh(nullblood.r3d.sphere(1.0, 96), r.zone)
        let _ = s.place(rock, nullblood.r3d.Instance {
            at: math.Vec3.new(r.made.to_f32() * 3.0, 0.0, 5.0), data: math.Vec4 { x: 1.0, y: r.picture.to_f32(), z: 0.0, w: 0.0 }
        }, look)
        r.made += 1
    }
    if r.made == 20 && !r.shown && shelf.ready(r.picture) { r.shown = true; s.show_zone(r.zone) }
}

/// The player has left.
fn leave(r: Room, mut s: nullblood.r3d.Scene, mut shelf: nullblood.gfx.Shelf) {
    s.free_zone(r.zone)
    shelf.free(r.picture)
}
```

- Let the place of the player in `World` decide what loads and what goes, and never let `World` wait for `ready`. A slow phone would then play a
  different game from a fast one. `ready` is only for the picture and the sound. If a player can arrive too early, make the way there longer.
- The engine spreads the load over frames: it starts one download of a picture, and sends at most 1 MB of meshes and one picture of 1024 x 1024, in
  each. So you can ask for all the pictures of a place at once. The work of making a shape is yours to spread, so make one or two in a frame.
- Overlap the two places. Load the next one well before the door, and free the last one a few steps after it.
- The engine drops its own copy of a mesh as soon as the GPU has it, so there's no long list of points that grows and doubles. But a page never
  gives memory back: it keeps the most it ever needed. So what counts is how much you make in one frame, and that includes `open`. In the walk
  below, a place has 40 meshes of 0.7 MB each. Making one of them per frame, the game's memory stayed at 14 MB. Ten per frame took 44 MB, and
  all 40 at once took 65 MB. The full walk makes its first place in `open`, so it had 64 MB at the start and still had 64 MB after 30 places. Stay
  near 1 MB of meshes per frame, which is also what the engine sends. If you need more at the start, make it in `open` and accept the size.
- Make a zone early and show it late. A hidden zone has no draw call and no shadow. `s.show_zone(zone, false)` hides one that you want back soon.
- **Build each mesh around its own middle, then put it in the world with `Instance.at`.** The engine measures how large a mesh is on the screen from
  the mesh's own origin. A piece of ground with its points at x = 300 counts as 300 m large, so it never gets a simpler level and is never too small
  for a shadow map. The engine still skips such a mesh when the camera can't see it, except in three cases: its look has a `bend`, it has more than
  4,096 copies, or it's a dense mesh. Those are drawn in every frame, even behind the player.
- Materials and looks belong to the whole scene, so make them once in `open`. A skinned figure or a dense mesh can't be in a zone, and
  the scene never gives its memory back. You can still make a new figure during play: only its own points go to the GPU, 0.4 MB for one of 6,400
  points. Making that figure took 3 ms on a fast laptop, and we haven't measured it on a phone, so make one per frame. When a figure leaves, hide
  it with `s.set(group, [])` and use it again for the next one.
- A sound that plays when you free its file fades out quickly, with no click.
- In 2D, `c.load_plate(mut g, file, width, height, true)` loads a painting during play, and `plate.free(mut g)` gives it back.

`games/labplaces` does all of this with places of 13 pictures, 0.94 million triangles and a minute of sound each. We walked through 30 of them, 1.7
seconds for each, on the same laptop. A new place was complete after 0.7 seconds. The memory was the same after each round, about 300 MB with two
places loaded. In a faster walk, 0.8 seconds for each place, neither Chrome nor Safari's engine dropped a frame, and the longest one took 21 ms.
Safari used to stop at the doors to decode the pictures. The engine now does that work in the background.
One door took 0.27 seconds, once in ten runs, and we never found out why, so walk through your own doors in Safari.

On a modern iPhone the same walk also had each place complete after 0.7 seconds, and the memory stayed the same: 221 MB on the GPU and 64 MB for the
game. At first, one frame at most doors took about 45 ms. The engine now starts one download per frame and decodes the pictures in the background, and
at 13 of 14 doors no frame took longer than 19 ms. That's one walk for each version. In one of the three walks, five places needed 0.9 to 1.1
seconds. So don't open a door after a fixed time: open it when the place is ready.

## One large painting

A painted wall or a whole painted scene can be one picture of 4,620 x 2,600, on real 3D forms that take the light and shadows of the scene. As plain
colors it takes 64 MB on the graphics card. `nullblood.gfx.Paintings` packs it to 16 MB while it loads, and your shader reads it like any other texture.

```blood items
/// The painting covers 16 x 9 meters of the world, with its lower edge at y = 0. Each point of a block shows the part that is at its place.
const PAINTED: str = r"
@group(2) @binding(0) var painting: texture_2d<f32>;
@group(2) @binding(1) var smooth_clamp: sampler;
fn surface(in: SurfaceIn, s: ptr<function, Surface>) {
    let size = vec2f(16, -9);
    let c = textureSampleGrad(painting, smooth_clamp, in.world.xy / size + vec2f(0.5, 1), in.world_dx.xy / size, in.world_dy.xy / size);
    (*s).color = mix(vec3f(0.2), c.rgb, c.a); // Gray until the painting is there.
}
"

struct Wall {
    paintings: nullblood.gfx.Paintings, cliff: nullblood.gfx.Painting, next: Option<nullblood.gfx.Painting> = .None
    look: nullblood.r3d.Look, layout: nullblood.gfx.BindLayout, clamp: nullblood.gfx.Sampler
}

/// What the shader reads: a painting and how to filter it.
fn bound(mut g: nullblood.gfx.Gpu, layout: nullblood.gfx.BindLayout, clamp: nullblood.gfx.Sampler, it: nullblood.gfx.Painting) -> nullblood.gfx.BindGroup {
    g.bind_group("painting", layout, [nullblood.gfx.Bind.view(0, it.view), nullblood.gfx.Bind.sampler(1, clamp)])
}

/// In `open`. The game doesn't wait for the picture.
fn paint(mut s: nullblood.r3d.Scene, mut g: nullblood.gfx.Gpu) -> Wall {
    let paintings = nullblood.gfx.Paintings.open(mut g)
    let cliff = paintings.load(mut g, "cliff.webp", 4620, 2600)
    let layout = g.bind_layout("painting", [
        nullblood.gfx.Slot.texture(0, nullblood.gfx.STAGE_FRAGMENT, "float"), nullblood.gfx.Slot.sampler(1, nullblood.gfx.STAGE_FRAGMENT, "filtering")
    ])
    let clamp = g.sampler(nullblood.gfx.SamplerDesc { label: "painting", address_mode_u: "clamp-to-edge", address_mode_v: "clamp-to-edge", max_anisotropy: 4 })
    let group = bound(mut g, layout, clamp, cliff)
    Wall { paintings: move paintings, cliff, look: s.look(mut g, PAINTED, false, .Some(layout), .Some(group)), layout, clamp }
}

/// The player comes near the next place. The old painting stays on the wall for now.
fn ask(mut w: Wall, mut g: nullblood.gfx.Gpu) { if w.next is .None { w.next = .Some(w.paintings.load(mut g, "cave.webp", 4620, 2600)) } }

/// First in each `draw`. When the next painting is there, it goes into the same look, and the old one goes away.
fn paintings(mut w: Wall, mut s: nullblood.r3d.Scene, mut g: nullblood.gfx.Gpu) {
    w.paintings.update(mut g)
    if w.next is .Some(new) && w.paintings.ready(new) {
        s.regroup(w.look, bound(mut g, w.layout, w.clamp, new))
        w.paintings.free(mut g, w.cliff)
        w.cliff = new
        w.next = .None
    }
}
```

- `cliff.view` works from the first frame. It's clear (all four numbers are 0) until the whole picture is there, and then it changes in one frame. You never see
  half a picture, and you don't make the bind group again.
- Soft edges work too. Give `s.look` a `true` for glass, and set `(*s).alpha = c.a` in the shader. Clear parts don't darken the edges of the smaller levels.
- **Call `update` in each `draw`, also under a menu.** One painting that loads holds back all other late pictures of the game, also those of a `Shelf`,
  until `update` has taken its last rows.
- The width and height must be multiples of 4, and multiples of 64 are best. Give the size of the file. Each smaller level has half the texels, rounded
  down, so another size stretches the smallest levels by about half a texel. 4620 x 2600 has this small error, and it works.
- A device has a largest texture and a largest buffer. A painting above them is `paintings.bad(cliff)` from the start, stays clear, and the log says
  the limits. The most common limits are 8,192 texels on a side and 128 MB with all levels, and as plain colors a texel takes 4 bytes.
- The first load waits until the shader that packs is compiled. The game goes on during that time.
- `paintings.free(mut g, cliff)` gives the memory back, also in the middle of a load. Nothing may draw it after that. A view that goes away while the
  game goes on calls `paintings.close(mut g)`: it frees them all and lets the other pictures load.
- **To show another painting in the same look, call `s.regroup(look, group)` first and then free the old one.** Both can be in the same frame. If you
  free first and draw before you call `regroup`, the game stops with an error. `regroup` compiles nothing, while a new look makes the shader compile again.
- Looks that share a `layout` share the group too. So for four places that can be near at the same time, make four layouts and four looks in `open`, and
  use them again and again.
- Paintings load one after the other. The large one above takes 0.4 seconds. In Safari's engine on a fast laptop no frame was late, while `g.load_image`
  stopped the game for 0.2 seconds. On a modern iPhone the large one takes 0.6 seconds, and one frame of 480 was late while six of them loaded.
- **On some phones a painting isn't smaller.** The packing needs a format called BC7. Computers have it, and so do iPhones with the A17 Pro chip or newer. Older
  iPhones don't, and other phones may leave it out. There the picture looks the same, but it takes the full 64 MB, and as much again for a moment while it
  loads. So plan the memory of your game for that. `paintings.packed()` tells you which one you have.
- The smaller levels stop at 1/64 of the size, because the picture is packed in strips and the last level of a strip is one block high. You'd notice only if the
  whole painting is narrower than 1/64 of its width on the screen, 72 pixels for the one above: then it starts to shimmer.
- Packing changes the colors a little. Flat, painted areas look the same. Look closely at thin bright lines on dark ground, where it shows first.

`games/labpaint` does all of this. Open it with `?seed=2` to see it without packing.

## Ground made while the player walks

Your code can also make the ground piece by piece, just ahead of the player, and free it behind them. The world can then be much larger than what fits in memory. We walked 1.7 km. Four rules:

1. **One zone for each piece that you make in one go.** A piece 16 m wide works well with a view of about 70 m.
2. **Load by the near edge of a piece, not by its middle.** A piece 16 m wide with its middle 72 m away can start at 61 m. One that's 48 m wide can start
   at 38 m, and then the player sees it appear.
3. **Keep one mesh at 0.7 MB or less, and make one per frame.** Split a heavier piece into several meshes in the same zone. It shows when all of them are there: 4.4
   MB in ten meshes took 10 frames.
4. **Put shared things in no zone.** Make the mesh of a leaf or a plant once in `open`. Only the groups that place it belong to the zone of a piece.

```blood items
/// Meters from the player to the near edge of a square piece with its middle at (`x`, `z`). Inside the piece it's 0.
priv fn to_edge(player: math.Vec3, x: f32, z: f32, side: f32) -> f32 {
    let (dx, dz) = ((player.x - x).abs() - side / 2.0, (player.z - z).abs() - side / 2.0)
    math.Vec2.new(std.f32.max(dx, 0.0), std.f32.max(dz, 0.0)).length()
}

test "a wide piece starts much nearer than its middle" {
    assert to_edge(math.Vec3.ZERO, 72.0, 0.0, 16.0) == 64.0 && to_edge(math.Vec3.ZERO, 72.0, 0.0, 48.0) == 48.0
    assert to_edge(math.Vec3.ZERO, 5.0, 5.0, 16.0) == 0.0
}
```

Load a piece when `to_edge` is below one distance, and free it above a larger one, say 60 m and 80 m. With a single distance, a player who steps back and forth
makes the same piece again and again.

We walked over ground like this in `games/labsquares`, in Chrome on an Apple M3 Max:

| A zone holds | Late frames | Work per frame, usual | Graphics memory at the end | Draw calls, usual |
| --- | ---: | ---: | ---: | ---: |
| 1 piece, 16 m wide | 0 | 0.21 ms | 84 MB | 103 |
| 4 pieces | 0 | 0.20 ms | 89 MB | 103 |
| 9 pieces | 0 | 0.18 ms | 89 MB | 96 |
| no zones, ten times as fast | 0 | 0.26 ms | 120 MB after 560 m, and still growing | 101 |

So larger zones bring almost nothing here. At ten times walking speed with one piece per zone, no frame was late in 1.7 km, and the memory stayed level.
Without zones nothing goes away, so the memory only grows.

This is one computer, with one run for each row, and no phone. If a phone has too many draw calls, measure larger zones there. In Safari's engine 8 of 4,788 frames were
late, and we don't know why. All the numbers are in [performance.md](../../../docs/research/performance.md).

## Test it

- Give the start place to `World` as a value, so that a test can begin anywhere and not only at the first door.
- Let a test cross the world at high speed and compare the hash of two runs.
- `games/labwide` (2D) and `games/labvast` (3D) are worlds with their size in the seed. `labwide/?seed=1024` has 1,024 screens. `labvast/?seed=8` is 8
  pieces of 128 m wide, so about 1 km. `games/labplaces` has places that come and go, and `games/labsquares` makes its ground while you walk. Go up in small steps in the first two: twice the number is four times the land.
