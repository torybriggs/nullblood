# One large world

Contents: how far memory goes, work only near the player, keep only the changes, pictures and land, places that come and go, test it.

You can walk from one end of a world to the other with no loading screen, and most games need no special system for it. Keep the whole world in
memory, and do the work of a tick and of a picture only near the player.

## How far memory goes

| World, all of it in memory | Start | Data | Graphics memory | What you notice |
| --- | ---: | ---: | ---: | --- |
| 2D, 1,000 screens of tiles, plants, lamps and animals | 0.1 s | 10 MB | 28 MB | nothing |
| 2D, 16,000 screens | 0.2 s | 34 MB | 28 MB | writing the save takes 9 ms of a frame |
| 2D, 64 pictures of 1024 x 1024 | 0.2 s | 9 MB | 284 MB | nothing on a laptop, but the page keeps as much again |
| 3D, 1 km wide, a mesh for each piece of land | 0.1 s | 50 MB | 68 MB | nothing |
| 3D, 4 km wide, the same | 0.9 s | 611 MB | 267 MB | nothing on a laptop, but don't expect a phone to open it |
| 3D, 2 km wide, with `nullblood.land` | 0.3 s | 84 MB | 143 MB | nothing |

So a 2D world of 1,000 screens needs nothing special, and neither does a 3D land of 1 km, or 2 km with `nullblood.land`.

We measured this on a fast laptop (Apple M3 Max, Safari's engine), not on a phone. A phone has a slower processor, and its browser closes a page
that uses too much memory. So open your largest world on a real phone early. `/bench/` on the address of `tools/serve` has a button for it: "How
large can a world be?".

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
- Load the pictures that you always need in `View.open`. For pictures that come and go in play, use `nullblood.gfx.Shelf`, as in the next part.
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
- The engine spreads the upload over frames: at most 1 MB of meshes and one picture of 1024 x 1024 in each. The work of making a shape is yours to
  spread, so make one or two in a frame.
- Overlap the two places. Load the next one well before the door, and free the last one a few steps after it.
- The engine drops its own copy of a mesh as soon as the GPU has it, so there's no long list of points that grows and doubles. But a page never
  gives memory back: it keeps the most it ever needed. So what counts is how much you make in one frame, and that includes `open`. In the walk
  below, a place has 40 meshes of 0.7 MB each. Making one of them per frame, the game's memory stayed at 14 MB. Ten per frame took 44 MB, and
  all 40 at once took 65 MB. The full walk makes its first place in `open`, so it had 64 MB at the start and still had 64 MB after 30 places. Stay
  near 1 MB of meshes per frame, which is also what the engine sends. If you need more at the start, make it in `open` and accept the size.
- Make a zone early and show it late. A hidden zone has no draw call and no shadow. `s.show_zone(zone, false)` hides one that you want back soon.
- **Build each mesh around its own middle, then put it in the world with `Instance.at`.** The engine skips what the camera and the shadows can't
  see, and it measures the size of a mesh from the mesh's own origin. A piece of ground with its points at x = 300 counts as 300 m large, so it's
  drawn in every frame, even behind the player.
- Materials and looks belong to the whole scene, so make them once in `open`. A skinned figure or a dense mesh can't be in a zone. Make those in
  `open` too: they share one buffer, and a new one during play can send all of them again.
- A sound that plays when you free its file fades out quickly, with no click.
- In 2D, `c.load_plate(mut g, file, width, height, true)` loads a painting during play, and `plate.free(mut g)` gives it back.

`games/labplaces` does all of this with places of 13 pictures, 0.94 million triangles and a minute of sound each. We walked through 30 of them, 1.7
seconds for each, on the same laptop. A new place was complete after 0.7 seconds. The memory was the same after each round, about 300 MB with two
places loaded. Chrome dropped no frame. In Safari's engine the longest frame at a door was usually about 27 ms, and 41 ms at worst.
One door took 0.27 seconds, once in ten runs, and we never found out why, so walk through your own doors in Safari.
We haven't measured it on a phone yet.

## Test it

- Give the start place to `World` as a value, so that a test can begin anywhere and not only at the first door.
- Let a test cross the world at high speed and compare the hash of two runs.
- `games/labwide` (2D) and `games/labvast` (3D) are worlds with their size in the seed. `labwide/?seed=1024` has 1,024 screens. `labvast/?seed=8` is 8
  pieces of 128 m wide, so about 1 km. `games/labplaces` has places that come and go. Go up in small steps there: twice the number is four times the land.
