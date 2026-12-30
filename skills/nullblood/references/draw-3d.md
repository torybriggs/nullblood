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
