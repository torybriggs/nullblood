# Draw in 3D

Contents: make once and move, camera, light, water, a second camera, own mesh, pictures on surfaces, words over the scene, when the picture is wrong.

`nullblood.r3d.Scene` has sun, sky, fog, lamps, shadows, materials and post effects. All fields with their defaults and all shapes:
`docs/r3d.md`. Meters, seconds, radians, y up, linear colors: `nullblood.r3d.rgb(0xRRGGBB)`.

## Make once, then move

Make meshes, materials, looks and groups in `View.open`, and keep the handles. In `draw` change only instances, camera and light.

```blood open
let stone = s.material(nullblood.r3d.Material { color: nullblood.r3d.rgb(0x8a8478), rough: 0.85, finish: .Stone })
let pillar = s.mesh(nullblood.r3d.cylinder(0.4, 3.0))
let spots: Vec<nullblood.r3d.Instance> = []
for i in 0u32..12 {
    let turn = i.to_f32() / 12.0 * std.f32.TAU
    spots.push(nullblood.r3d.Instance { at: math.Vec3.new(6.0 * std.f32.cos(turn), 1.5, 6.0 * std.f32.sin(turn)), material: stone })
}
let ring = s.group(pillar, spots)                                 // one draw call for all copies
s.set(ring, spots[0..6])                                          // each frame that it changes. A shorter list hides the others
```

- Trees, bushes, grass, flags and wind are ready: `plants.md`. Fire, smoke, sparks, rain, snow and words in the world too: `effects.md`.
- One group for all copies of a mesh. For thousands use `s.fill(group, count) { mut out => ... }` with `Instance.write`.
- Give a group its largest list one time in `open`. Later growth takes time in a frame.
- A group stays as long as the scene. Meshes and groups that come and go with a place are in a zone: `s.open_zone()`, `s.free_zone(zone)`, in
  `large-worlds.md`.
- The middle of a `box`, `sphere` or `cylinder` is at its position. So half of a box is below the floor at y = 0.
- A small dust or spark casts no shadow: `s.group(mesh, list, look, false)`.
- `shape.add(other, at, turn, size)` joins parts to one mesh. Do that for a thing that moves as one.

## The camera

```blood draw
let eye = math.Vec3.new(w.x, 1.6, 4.0)
let way = math.Vec3.new(std.f32.sin(w.yaw), -0.1, 0.0 - std.f32.cos(w.yaw))   // yaw 0 looks along -z
p.s.camera = nullblood.r3d.Camera { eye, target: eye.add(way), fov: 1.0, near: 0.05 }
p.s.time = w.t.to_f32() * nullblood.DT                                // clouds and looks move with it
p.s.draw(mut g)
```

- `fov` is vertical. A phone in portrait sees little at the sides: use more `fov`, or move `eye` back when `g.width < g.height`.
- The sky shows only if the camera looks down by less than half of `fov`.
- Set `s.cut = true` for one frame when the camera jumps, or when the game jumps in time (another hour, a save). The game says it: a picture cannot know it from a color. If not, the old picture smears at quality 2 and 3.
- `nullblood.feel.Follow`, `Shake` and `Spring3` move a camera well: `docs/feel.md`.

## A camera that is far away

A small `fov` from 60 to 200 m gives an almost flat view, as in a strategy game. `sun.reach` and the fog count from the eye, so set them for this distance:

```blood draw
let (away, deep) = (120.0f32, 25.0f32)                 // meters to the middle of the scene, and from there to its nearest and farthest visible point
p.s.camera = nullblood.r3d.Camera { eye: math.Vec3.new(0.0, 0.55, 0.83).scale(away), target: math.Vec3.ZERO, fov: 0.12, near: away - deep }
p.s.sun.reach = (away + deep) * 1.15                   // shadows fade over the last 12 % of `reach`
```

- With the default `reach` of 80, a scene at 120 m has no shadow, only the small dark spot of `touch`.
- The shadow maps share the way from `near` to `reach`. With the default `near`, most of them lie in the empty air before the scene. Here, `near: 95` in place of 0.1
  makes the shadows two to four times as sharp, with the same number of maps.
- `near` cuts away what is nearer. If the front of the ground is gone, `deep` is too small. A thing before `near` still throws its shadow.
- If the camera moves in and out, calculate both from the distance in each frame.
- The fog covers the empty air too. From a low camera, 0.02 is mist at 20 m and makes all gray at 120 m: divide `density` by 6 for 6 times the distance. Then near and far
  things in the scene have almost the same fog. A high camera needs less change, because the fog gets thin above `base` (`falloff`): look at a capture.
- For mist that starts in the scene, set `density: 0.0` and give the looks their own air (`shaders.md`):
  `let part = 0.8 * smoothstep(105.0, 140.0, in.distance); (*s).air = vec4f(vec3f(0.55, 0.65, 0.8) * part, part);`

## Light

Do it in this order: sun, then exposure, then lamps, then bloom.

- `s.sun.to` points to the sun. A low sun (`y` 0.2 to 0.4) gives long shadows and shape. A sun behind the camera makes all flat.
- `s.sun.reach` is where shadows end, in meters from the eye. Make it as small as the scene permits: shadows get sharper.
- `s.sky` lights each surface. `gradient: true` gives your own colors. Below the horizon, `ground` shows.
- `s.fog` separates near from far. 0.01 is mist, 0.05 is thick. It also hides the end of the floor.
- A lamp is `s.lights.push(nullblood.r3d.Light { at, color, power: 6.0, range: 8.0 })`, 64 at most. A small `range` costs less.
- A lamp with `shadow: true` does not shine through a wall. Use it for the one to five lamps that matter: a torch, a lantern, a flash. The others stay
  without. Call `lamp_shadows` before each `draw`, after you set the camera and the lamps:

```blood draw
p.s.lights.clear()
p.s.lights.push(nullblood.r3d.Light { at: math.Vec3.new(1.0, 2.0, 0.0), power: 40.0, range: 14.0, radius: 0.05, shadow: true })
p.s.lamp_shadows(mut g)
p.s.draw(mut g)
```

- A material with `glow` does not light others. Put a `Light` at the same place.
- A closed room is as light as the outside, because the sky lights each surface. For a dark room set `s.sky.ambient` low and use lamps, or use
  `set_probes` ("Light that bounces" in `docs/r3d.md`).
- Do not change the sun or the sky in each frame: their light is made again each time.

## Water

A river, a lake or a flooded hall. It draws after all solid things, and it needs the form of its ground in WGSL. All fields and functions: "Water" in
`docs/r3d.md`. Copy from `games/labford`.

```blood items
const BED: str = r"
fn water_bed(p: vec2f) -> f32 { return length(p) * 0.2 - 2.0; }      // the same form as the ground mesh: a bowl
"

struct Lake { s: nullblood.r3d.Scene, water: nullblood.r3d.Water }

fn open_lake(mut g: nullblood.gfx.Gpu) -> Lake {
    let s = nullblood.r3d.Scene.open(mut g)
    let _ = s.place(s.mesh(nullblood.r3d.heightfield(60.0, 60.0, 90, 90) { x, z => (x * x + z * z).sqrt() * 0.2 - 2.0 }), nullblood.r3d.Instance {})
    let water = nullblood.r3d.Water.open(mut g, mut s, BED, nullblood.r3d.WaterLook { clear: 2.0, waves: 0.04, foam: 0.7 })
    Lake { s: move s, water: move water }
}

fn draw_lake(mut p: Lake, mut g: nullblood.gfx.Gpu, seconds: f32) {
    p.s.time = seconds                       // the waves need it
    p.water.look.level = 0.1 * seconds.sin()  // each field can change
    let water = p.water
    p.s.draw_extra(mut g, { mut s, mut g, m => water.part(mut s, mut g, m) })
    p.water = water
}
```

- Make `waves` small: 0.03 to 0.08 for a river, 0.01 for a hall. A river needs `flow` 0.5 or more.
- Set `from` and `to` for a hall or a pool. If not, the water goes to the horizon.
- Look at it at quality 1 and 2. Quality 1 does not know stones and posts in the water.

## A line around things, and a figure behind a wall

A dark line around a form, as in a drawing, and a bright line around the parts of a figure that something hides. Both need a mesh whose shape says `lined()`. With `mesh_levels`, each level says it.

```blood open
let shape = nullblood.r3d.capsule(0.3, 1.2)
let hero = s.place(s.mesh(shape.lined()), nullblood.r3d.Instance { at: math.Vec3.new(0.0, 0.9, 0.0) })
s.set_line(hero, nullblood.r3d.Line { width: 1.5, color: nullblood.r3d.rgb(0x1A1014), reach: 60.0 })
s.set_hidden_line(hero, nullblood.r3d.Line { width: 2.0, color: nullblood.r3d.rgb(0xFFC040), rank: 1 })
```

A figure is often many groups: a body, each piece of clothing, a weapon. Give all of them the same `Line`, with the same `rank`. Then there is one line around
the whole figure, and none between the body, the clothes and the weapon:

```blood open
let part = nullblood.r3d.Instance { at: math.Vec3.new(0.0, 0.9, 0.0) }
let body = s.place(s.mesh(nullblood.r3d.capsule(0.3, 1.2).lined()), part)
let coat = s.place(s.mesh(nullblood.r3d.capsule(0.34, 0.6).lined()), part)
let sword = s.place(s.mesh(nullblood.r3d.box(0.06, 1.2, 0.02).lined()), nullblood.r3d.Instance { at: math.Vec3.new(0.4, 1.0, 0.2) })
let gold = nullblood.r3d.Line { width: 2.0, color: nullblood.r3d.rgb(0xFFC040), rank: 1 }
for g in [body, coat, sword] { s.set_hidden_line(g, gold) }
```

- A new weapon or a new coat needs the call too. A part without it is not in the line, and a part with another `rank` gets a line of its own.
- A real gap in the figure, as between an arm and a blade, has its own line. In a narrow gap that is a short, thin piece.
- `width` is in points of the page, so the line has the same width near and far. A width below one pixel of the 3D picture counts as one pixel, because a thinner
  line breaks into dots.
- `reach` is where the line ends. Up to 60 % of that distance it has its full width. From there it gets thinner, and in the last part it does break into dots, until it
  is gone. So a field of stones loses its lines in a soft band and not at one hard border. The dots flicker a little while the camera moves.
  Set `reach` for a large place: far away, small things are closer together than their lines, and they turn into one dark mass.
- A line does not repair flicker. It adds a little of its own, because it is one more thin, dark edge that moves over the pixels. If the picture flickers, see
  "The picture flickers while the camera moves" below.
- You can change both lines in each frame, and `width: 0.0` takes them away. A figure keeps its line when it moves or bends.
- Several figures of one `rank` also share one line, each part in its own color. Give the hero a higher `rank` than the enemies, and the hero keeps a whole
  line when an enemy is before or behind them.
- Leaves, nets and fences have holes, so a hidden line behind them breaks into small pieces that flicker. Call `s.set_cover(vines)` for such a group. The leaves
  look the same, and the line goes on over the holes. Do it for the few groups over a path: a cover draws all its cards
  once more in each frame, and a whole forest of them costs more than the line.
- For a line with its own light, put `fn line_light(in: SurfaceIn, color: vec3f) -> vec3f` in the look. Such a look cannot read the motion image.

What they cannot do:

- A form must be closed. Give a cape or a flag some thickness: an open sheet shows a dark back.
- An instance with a different `scale` on each axis gets a line that is thinner at its short ends. Give the size to `box` and keep the scale even.
- A look with holes (`fn cut`) gets no line, a mesh of `Scene.dense` gets none, and glass gets no `set_line`. The game stops and says so.
- A hidden line starts where the thing in front is about 0.4 m nearer to the camera, so the floor does not hide the feet. A leg that is deeper than that in the
  ground has a line.
- A hidden line is over glass, water, smoke and particles, and the fog does not cover it. Only what a game draws at the moment `Over` can cover it, at quality 2 and 3.
  A group with both lines also shows its usual line over glass and water in front of it. The picture of a second camera has no hidden lines.
- Each line draws the mesh of the group again, and a hidden line does it two or three times. On a modern iPhone at medium, the hidden line of one hero (30,000 triangles)
  costs too little to measure. The lines of that hero and eight enemies (25,000 triangles each) add 0.16 ms to a picture of 2.76 ms. So give a line to the figures that
  need it now, and not to a whole crowd. The numbers: "Lines" in `docs/r3d.md`.

## A second camera: split screen, map, mirror

`Eye` draws the scene again from another place, to a part of the canvas. All parts: "A second camera" in `docs/r3d.md`. Copy from `games/labford`.

```blood items
struct Two { s: nullblood.r3d.Scene, map: nullblood.r3d.Eye }

fn open_two(mut g: nullblood.gfx.Gpu) -> Two {
    let s = nullblood.r3d.Scene.open(mut g)
    let map = nullblood.r3d.Eye.open(mut g, mut s, nullblood.post.Part { x: 0.76, y: 0.05, wide: 0.2, high: 0.3 })
    Two { s: move s, map: move map }
}

fn draw_two(mut p: Two, mut g: nullblood.gfx.Gpu, hero: math.Vec3) {
    p.map.camera = nullblood.r3d.Camera { eye: hero.add(math.Vec3.Y.scale(40.0)), target: hero, fov: 0.5 }
    let map = p.map
    p.s.draw_extra(mut g, { mut s, mut g, m => map.part(mut s, mut g, m) })
    map.show(mut g, p.s)                     // after the scene, before the HUD
    p.map = map
}
```

- A split screen: `s.part = nullblood.post.Part { wide: 0.5 }`, `s.resize(mut g)`, and an `Eye` with `Part { x: 0.5, wide: 0.5 }`. On a phone in portrait, put
  one above the other.
- Each `Eye` draws the scene again. Make its part small, or set `on = false` when nobody looks at it.
- Water in the picture: `eye.part_with(mut s, mut g, m, { mut s, mut g, m => water.part(mut s, mut g, m) })`.
- A picture of an item for a menu: put the item on a small stage far below the level, with its own lamp, and point the `Eye` at it.

A screen on a wall is a look that reads the picture. `open_picture` gives it a fixed number of pixels, and the camera is a usual `Eye`:

```blood items
const SCREEN_CODE: str = r"
@group(2) @binding(0) var live: texture_2d<f32>;
@group(2) @binding(1) var live_sampler: sampler;
fn surface(in: SurfaceIn, s: ptr<function, Surface>) {
    (*s).color = vec3f(0.0);
    (*s).glow = textureSampleGrad(live, live_sampler, in.uv + 0.5, in.uv_dx, in.uv_dy).rgb;     // a plane of 1 m has -0.5 to 0.5
}
"

/// A screen of 4 x 2.25 m that stands at `at`, and its camera.
fn add_screen(mut s: nullblood.r3d.Scene, mut g: nullblood.gfx.Gpu, at: math.Vec3) -> nullblood.r3d.Eye {
    let eye = nullblood.r3d.Eye.open_picture(mut g, mut s, 640, 360)
    let layout = g.bind_layout("screen", [nullblood.gfx.Slot.texture(0, nullblood.gfx.STAGE_FRAGMENT, "float"), nullblood.gfx.Slot.sampler(1, nullblood.gfx.STAGE_FRAGMENT, "filtering")])
    let smooth = g.sampler(nullblood.gfx.SamplerDesc { label: "screen", mag_filter: "linear", min_filter: "linear" })
    let group = g.bind_group("screen", layout, [nullblood.gfx.Bind.view(0, eye.view()), nullblood.gfx.Bind.sampler(1, smooth)])
    let look = s.look(mut g, SCREEN_CODE, false, .Some(layout), .Some(group))
    let _ = s.group(s.mesh(nullblood.r3d.plane(1.0, 1.0)), [nullblood.r3d.Instance { at, turn: math.Quat.from_rotation_x(1.5707963), scale: math.Vec3.new(4.0, 1.0, 2.25) }], look)
    eye
}
```

## Your own mesh

A prop, a building or a creature: `model.md`. This is for single triangles. How many triangles and draw calls a picture has: `tools/mesh <game>`.

`Shape` takes vertices and triangles. The front of a triangle is counterclockwise. In `quad(a, b, c, d)`, `a b` is the lower side from
left to right and `c d` is above it, seen from the front. A wrong order makes the face invisible, with no error.

```blood items
/// A wall from `a` to `b` on the floor, seen with `a` at the left. One picture for each meter.
fn add_wall(mut s: nullblood.r3d.Shape, a: math.Vec3, b: math.Vec3, height: f32) {
    let up = math.Vec3.Y.scale(height)
    let normal = b.sub(a).cross(math.Vec3.Y).normalize_or_zero()
    let long = a.distance(b)
    let p = s.vertex(a, normal, 0.0, height)
    let q = s.vertex(b, normal, long, height)
    let r = s.vertex(a.add(up), normal, 0.0, 0.0)
    let t = s.vertex(b.add(up), normal, long, 0.0)
    s.quad(p, q, r, t)
}
```

The `uv` of `plane` and `heightfield` is in meters from the center: a plane of 2 m has -1 to 1. For 0 to 1 write `in.uv / size + 0.5` in the look.

Join all parts that do not move and have one material in one `Shape`. A mesh is not made again in play: for a thing that changes, use instances.

## A land with four materials

`nullblood.r3d.Layers` mixes four pictures on one land, with no shader of your own. A layer comes where its height and its slope are right, and
where a painted map puts it. The pictures have their height in alpha. So stones stand out of the grass at a border, and no border is a line.

```blood items
/// In `View.open`. `height` gives the land for an x and a z.
fn valley(mut s: nullblood.r3d.Scene, mut g: nullblood.gfx.Gpu, height: (f32, f32) -> f32) {
    let steep = math.Vec2 { x: 0.13, y: 0.30 }                                 // 0 is flat, 0.3 is 45 degrees, 1 is a wall
    let low = math.Vec2 { x: -100.0, y: 0.6 }                                  // meters
    let map = nullblood.r3d.LandMap { file: "map.webp", from: math.Vec2 { x: -120.0, y: -120.0 }, to: math.Vec2 { x: 120.0, y: 120.0 } }
    let land = nullblood.r3d.Layers.open(mut g, mut s, map, [
        nullblood.r3d.LandLayer { picture: "grass.webp", deep: 0.022 }             // everywhere, and white in the map
        nullblood.r3d.LandLayer { picture: "earth.webp" }                          // red in the map
        nullblood.r3d.LandLayer { picture: "rock.webp", size: 4.0, steep }         // green in the map, and each steep place
        nullblood.r3d.LandLayer { picture: "sand.webp", high: low }                // blue in the map, and each low place
    ])
    let ground = s.mesh(nullblood.r3d.heightfield(240.0, 240.0, 360, 360, height))
    let _ = s.place(ground, nullblood.r3d.Instance { material: land.material }, land.look)
}
```

- Black in the map lets the height and the slope decide. White keeps a place free for the first layer. With no map, write `LandMap {}`.
- A picture repeats with no seam: its color is in RGB, and its height is in alpha. `games/labland/ground.mjs` makes four of them and the map
  in code. `tools/lib/tile.mjs` has the noise that repeats.
- You do not see the repeat, because the picture has two turns, large stains (`stain`) and a larger copy from far.
- A layer with `steep` gets its picture from the side, so the beds of a rock stay level.
- Safari and Chrome give other colors when they make a picture with low alpha smaller. Probably Safari weighs the color by the alpha. The grass
  of `labland` is about 2 levels of 255 brighter in Safari, and an enlarged piece of it shows no clear difference. The sand, with no alpha below
  41, is equal to 1 level. For the same colors in each browser, use no low alpha, or a picture with the size `Graphics.photo_size`.
- `games/labland` is the example. All passes of one frame take 0.6 to 1.1 ms of the GPU at 1189x671 with 4 samples, and 1.0 to 1.3 ms in the form
  of Safari, 1902x1074 with 1 sample (Apple M3 Max, Chrome, Blood 0.0.26, quality 1, the GPU alone, `bench/crowd/lab.mjs [safari]`). Two runs
  can differ by 0.4 ms, and the cause is not known. A phone was not measured.
- The land of a large world with a path of the player and grass is `engine/land`, and Slumberfell uses it.

## Pictures on surfaces

Pictures from files: `nullblood.r3d.Pictures` (`assets.md`), with no shader. A `.glb` model brings its own. This is for pixels that you make in
code: a look with its own texture.

```blood items
const PICTURE_CODE: str = r"
@group(2) @binding(0) var surface_pictures: texture_2d_array<f32>;
@group(2) @binding(1) var surface_sampler: sampler;
fn surface(in: SurfaceIn, s: ptr<function, Surface>) {
    let texel = textureSampleGrad(surface_pictures, surface_sampler, in.uv, u32(in.data.y), in.uv_dx, in.uv_dy);
    (*s).color *= texel.rgb;
}
"

/// A look with one picture of 64 x 64 for each layer. `Instance.data.y` selects the layer.
fn picture_look(mut s: nullblood.r3d.Scene, mut g: nullblood.gfx.Gpu, layers: u32) -> nullblood.r3d.Look {
    let side: u32 = 64
    let levels = nullblood.gfx.mip_count(side, side)
    let texture = g.texture(nullblood.gfx.TextureDesc {
        label: "pictures", size: nullblood.gfx.Extent { width: side, height: side, depth_or_array_layers: layers }
        format: "rgba8unorm-srgb", mip_level_count: levels
        usage: nullblood.gfx.TEXTURE_BINDING | nullblood.gfx.TEXTURE_COPY_DST | nullblood.gfx.TEXTURE_TARGET
    })
    let mips = nullblood.gfx.Mips.open(mut g, "rgba8unorm-srgb")
    for layer in 0..layers {
        let texels = Vec.with_capacity<u32>((side * side).to_u64())
        for y in 0..side { for x in 0..side {
            let light: u32 = if (x / 8 + y / 8 + layer) % 2 == 0 { 200 } else { 90 }
            texels.push(light | (light << 8) | (light << 16) | (255 << 24))      // red is the lowest byte
        } }
        g.write_texture(texture, 0, layer, nullblood.gfx.Extent { width: side, height: side }, side * 4, texels)
        mips.fill(mut g, texture, levels, layer)                  // without the small levels, far pictures flicker
    }
    let layout = g.bind_layout("pictures", [
        nullblood.gfx.Slot.texture(0, nullblood.gfx.STAGE_FRAGMENT, "float", "2d-array")
        nullblood.gfx.Slot.sampler(1, nullblood.gfx.STAGE_FRAGMENT, "filtering")
    ])
    let group = g.bind_group("pictures", layout, [
        nullblood.gfx.Bind.view(0, g.view(nullblood.gfx.ViewDesc { texture, dimension: "2d-array" }))
        nullblood.gfx.Bind.sampler(1, g.sampler(nullblood.gfx.SamplerDesc { label: "pictures", mag_filter: "nearest" }))
    ])
    s.look(mut g, PICTURE_CODE, false, .Some(layout), .Some(group))
}
```

- Give the look to `group` or `place` as the third argument. Give the instance `data: math.Vec4 { x: 1.0, y: layer, z: 0.0, w: 0.0 }`. `x` multiplies the glow.
- `mag_filter: "nearest"` keeps square pixels. `"linear"` is smooth.
- Set `(*s).alpha` and pass `true` for `glass` when a part of the picture is clear. Glass groups draw in their order: sort them far to near.
- Set the material to white (`math.Vec3.ONE`) to see the true colors of the picture.

## Words over the scene

Keep an `nullblood.r2d.Canvas` in the picture. After the 3D draw call `c.begin(g, nullblood.r2d.Camera {})`, `c.hud()`, the words, and
`c.end_over(mut g)`. The 3D starter does it. A mark at a place in the world: `s.spot(way)`, see `tools/api Scene.spot`.

## The picture flickers while the camera moves

First find where. `tools/flicker GAME --script '240 KeyW' --shots 200-211` plays a slow walk and marks the pixels that go up and down again. Give the keys of your own
game. A turn is mostly too fast, and then the tool stops and says so. Read the first lines of the tool. It prints one number and the worst places with their tick, so you can compare before and after. Fire, sparks and water flicker too, and that is right.

Then go through this list in order. The first causes are faults, and the last ones are the price of a style.

| Cause | How to see it | What to do |
| --- | --- | --- |
| Two surfaces at the same height | Flat patches or stripes change color, with straight borders. They stay when the shadows are off | Move one of them by 1 cm, more if it is far away. Or cut the hidden one out |
| The sun turns | Only the edges of shadows crawl. With `s.sun.shadow = false` it stops | Do not change `s.sun.to` in each frame. Change it in steps, or at a cut. Slow changes of `s.sun.reach` and `fov` are calm, because the shadow maps change their size in steps. The far end of the shadows still moves with `reach` |
| A line is thinner than a pixel | Ropes, posts and wires break into dots that run along them. Look at the picture, because a few thin lines hardly change the number | Make the thing thicker with distance, or let it fade out. One pixel has no gaps, and two pixels look even. Count pixels of the 3D picture, which can be smaller than the canvas |
| Too much fine detail | Grass, leaves or a pattern glitter all over, far away more than near | Use fewer and larger things far away. A picture of your own needs its small levels: `mips.fill` |
| One sample for each pixel | All edges crawl a little, and the parts above are right | Use TAA, or accept it |

**Which scene has TAA.** TAA mixes each picture with the ones before, so fine detail stays calm. `Scene.open(mut gpu)` has it at quality 2 and 3, which is what a computer gets.
`Scene.open(mut gpu, true)` has it at each quality, also on a phone, and costs more there. `s.smooth = false` turns it off. `Scene.open_plain` never has it: it takes 4 samples at the
edges in Chrome, and in Safari one sample and a filter. That filter makes edges smooth and keeps a thin line whole if the line is one pixel wide or more. It does not calm fine detail.

In one test, a walk through a dense garden, TAA took away about half of the flicker. In motion it also makes thin lines weak: an outline of one or two pixels and the joints of a floor
lost about half of their dark pixels, and came back when the camera stood still. So TAA fits a realistic scene, and a drawn look with thin dark lines is better without it. Look at both in motion.

## When the picture is wrong

| You see | Look at |
| --- | --- |
| Nothing, or one color | Camera inside a thing, `target` equal to `eye`, wrong winding, `alpha` 0, a scale of 0 |
| All flat and gray | The sun is behind the camera, or `exposure` is wrong. Lower the sun and turn it to the side |
| Gold or metal is brown or black | It reflects a dark sky. Add clouds, a lighter `horizon` or a lamp |
| The pattern is too strong or too small | `Material.size` is the meters for one repeat, `relief` its depth. `finish: .Smooth` has no pattern. `second` with `mottle` (0 to 1) mixes in a second color |
| Soft, unclear shadows | `sun.reach` is too large, or `camera.near` is too small for a camera that is far away |
| No shadows, or only a dark spot at the feet | `sun.reach` is smaller than the distance from the eye to the scene |
| Smears behind moving things | A jump without `cut`, or a group that you made again in place of `set` |
| Good on `desktop`, bad on `phone` | Quality 1 has no contact shadow, no reflections and no light shafts. Do not depend on them |
| The model is not there | In play the file comes some frames later. A capture waits for it, so look at `models.problem` |
