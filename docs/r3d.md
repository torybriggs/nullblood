# The 3D scene

Source: `engine/r3d/`. Example: `games/lab3d/`. A game makes its content one time and then changes fields and instances.

```blood
let s = nullblood.r3d.Scene.open(mut gpu)
let gold = s.material(nullblood.r3d.Material { color: nullblood.r3d.rgb(0xE8B23A), metal: 1.0, rough: 0.25, finish: .Metal })
let ball = s.mesh(nullblood.r3d.sphere(0.5))
let far = s.mesh_levels([nullblood.r3d.sphere(0.5, 48), nullblood.r3d.sphere(0.5, 12)])     // less detail when small
let statue = s.dense(shape)                                                          // up to millions of triangles: see below
let one = s.place(ball, nullblood.r3d.Instance { at: math.Vec3.Y, material: gold })     // one object
let many = s.group(far, instances)                                                  // copies of one mesh
s.set(one, [nullblood.r3d.Instance { at, turn, material: gold }])                        // each frame that it moves
s.fill(many, 10000) { mut out => for i in 0u32..10000 { item(i).write(mut out, i) } } // thousands
let lava = s.look(mut gpu, "fn surface(in: SurfaceIn, s: ptr<function, Surface>) { (*s).glow = vec3f(4, 1, 0); }")
let glass = s.look(mut gpu, code, true)                                              // set `alpha` in its code
let mark = s.mesh(wall.decal(at, turn, size))                                        // paint on `wall`: a glass look
let arm = s.skin(shape) { p => nullblood.r3d.hold(0, 1, bend(p)) }                       // one mesh, one pose
s.pose(arm, [nullblood.r3d.Bone {}, nullblood.r3d.Bone.new(elbow, elbow, turn)])
let hall = s.open_zone()                                                             // a part that comes and goes during play: see below
s.camera = nullblood.r3d.Camera { eye, target, fov: 0.9 }
s.sun = nullblood.r3d.Sun { to, power: 6.0 }
s.sky = nullblood.r3d.Sky { clouds: 0.4 }
s.fog = nullblood.r3d.Fog { density: 0.01 }
s.lights.push(nullblood.r3d.Light { at, color, power: 9.0, range: 8.0 })                 // at most 64
s.draw(mut gpu)                                                                      // `resize` on a new canvas size
s.draw_extra(mut gpu, nullblood.r3d.skin_part)                                           // in its place with a skin. A dense mesh needs `dense_part`, probes `probe_part`, guises `guise_part`, and glass `behind_part`. For more than one: `engine/r3d/extra.blood`
```

## All fields

Each field has a default, so write only the ones that change: `nullblood.r3d.Sun { power: 3.0 }`. Names below are in `nullblood.r3d`.
`Vec3`, `Vec4` and `Quat` are in `math`. Units are meters, seconds and radians. Y is up. Colors are linear: use `rgb(0xRRGGBB)`.
Set a field of the scene at any time, for example `s.sun.power = 2.0`. A change of the sun or the sky makes the sky light
again. Do not change them in each frame.

| `Scene` | Default | |
| --- | --- | --- |
| `camera`, `sun`, `sky`, `fog`, `lights` | | See below |
| `exposure` | 1.0 | Multiplies all light. First make this correct, then the lamps |
| `bloom` | 0.12 | Glow around parts brighter than about 1. 0 is off. Quality 0 and 1 draw it only with `s.grade.phone_bloom = true` |
| `grade` | | Contrast, saturation, grain: `nullblood.post.Settings` |
| `time` | 0.0 | Set it each frame: clouds and `surface` code use it |
| `params` | 0 | 24 `Vec4` for `surface` code: `frame.params[0]` to `[23]` |
| `cut` | false | True for one frame when the camera jumps |
| `scale` | 0.0 | Render pixels for each canvas pixel. 0 selects it. Call `resize` after a change |
| `touch` | 0.35 | Quality 2+: small sun shadows where objects touch, reach in meters |
| `contact` | 1.0 | Quality 2+: dark corners in sky light, reach in meters |
| `shafts`, `reflections` | 0.0 | Quality 2+: light beams in the fog, and reflections of the scene. 0 to 1 |
| `smooth` | true | Quality 2+: TAA |
| `part` | all | The part of the canvas for this camera, 0 to 1: `nullblood.post.Part { x, y, wide, high }`. Call `resize` after a new size |
| `over`, `soft` | false | A part draws after glass and the smoothing (`Moment.Over`). `depth_copy` has the depth, for soft smoke |

| `Camera` | Default | |
| --- | --- | --- |
| `eye`, `target` | (0, 2, 8), 0 | It looks from `eye` to `target` |
| `fov` | 0.8 | Vertical. On a tall phone screen use more, or move `eye` back |
| `roll`, `near` | 0.0, 0.1 | There is no far limit. Nothing nearer than `near` shows, and the shadow maps start there |

| `Sun` | Default | |
| --- | --- | --- |
| `to` | (0.5, 0.7, 0.4) | Points **to** the sun. A low `y` gives long shadows and red light |
| `color`, `power` | 1, 6.0 | The air makes a low sun weak and red. `power: 0.0` is no sun |
| `width` | 0.012 | More gives softer shadows |
| `reach` | 80.0 | Shadows end here, in meters from the eye, not from the target. They fade over the last 12 %. Make it as small as the scene permits: shadows get sharper. A camera that is farther away than this has none: "A camera that is far away" in `skills/nullblood/references/draw-3d.md` |
| `maps` | 3 | The most shadow maps. Each one draws the scene again. Quality 2 and 3 have 3, quality 1 has 2, quality 0 has 1 |
| `shadow` | true | The first shadow makes the shadow map, and the scene keeps it. With `false` from the start, the map (4 to 50 MB at quality 0 to 2) is never made |

| `Sky` | Default | |
| --- | --- | --- |
| `gradient` | false | False: real air, from the place of the sun. True: the colors `top` and `horizon` |
| `top`, `horizon` | dark blue | Only with `gradient: true` |
| `ground` | (0.16, 0.14, 0.12) | Below the horizon. It sends light up |
| `haze`, `clouds`, `stars` | 0.4, 0.0, 0.0 | 0 to 1 |
| `bright` | 1.0 | Of the picture of the sky and its light |
| `ambient` | 1.0 | Only of the light from the sky on objects |

| `Fog` | Default | |
| --- | --- | --- |
| `density` | 0.0 | Per meter, from the eye. 0.01 is mist, 0.05 is thick |
| `falloff`, `base` | 0.12, 0.0 | It gets thin above the height `base` |
| `color`, `from_sky` | 1, 1.0 | `from_sky: 1.0`: `color` multiplies the sky light. `0.0`: `color` is the fog color |
| `glow` | 1.0 | Light around the sun |

| `Light` | Default | |
| --- | --- | --- |
| `at` | **necessary** | |
| `color`, `power` | 1, 10.0 | `power` is the light at 1 meter |
| `range` | 12.0 | It ends here. A small value costs less |
| `radius` | 0.1 | Size of the lamp in highlights |
| `aim`, `cone` | down, 0.0 | `cone` above 0 (half angle) makes a spot |
| `shadow` | false | Walls and things stop its light. It needs `s.lamp_shadows(mut gpu)` in each frame before `draw` |

| `Probes` (`set_probes`) | Default | |
| --- | --- | --- |
| `power` | 1.0 | 0 is off. 1 is real light. More is brighter than real |
| `at`, `size` | 0, (16, 8, 16) | The volume with bounced light, meters |
| `glow` | 1.0 | How much `Material.glow` lights the room. 0 if each glowing object also has a `Light` |

| `Material` | Default | |
| --- | --- | --- |
| `color` | 0.5 | |
| `metal` | 0.0 | 0 or 1. A metal has no color without something to reflect |
| `rough` | 0.5 | 0.05 is a mirror, 0.3 is polished, 0.9 is dry |
| `glow` | 0 | Emitted light. Above about 4 it blooms. It does not light other objects: add a `Light` |
| `finish` | `.Smooth` | Pattern: `.Smooth .Stone .Concrete .Metal .Brushed .Wood .Sand .Tiles .Panels .Soil` |
| `size`, `relief`, `grain` | 1.0, 1.0, 0.5 | Meters for one repeat, depth of the pattern, and its change of `rough` |
| `second`, `mottle` | 0.3, 0.0 | Second color in stains, and how much of it |
| `wear`, `worn`, `worn_metal` | 0.0, gray, 1.0 | Paint gone at the edges, and what is below it |
| `coat` | 0.0 | Clear varnish: car paint, wet stone |

| `Photo` (`Pictures.add`: a material from files) | Default | |
| --- | --- | --- |
| `color` | **necessary** | Files are in `games/<game>/assets/`. Use the materials with the look `Pictures.look` |
| `normal`, `rough`, `shade` | none, none, false | Relief (green is up), roughness (green), and `shade`: occlusion in the red of `rough` |
| `size`, `wrap` | 1.0, false | Meters for one repeat, from three sides. With `wrap`: on the UV of the mesh |
| `tint`, `dull`, `metal`, `coat` | 1, 1.0, 0.0, 0.0 | `tint` and `dull` multiply the pictures |
| `relief`, `stain` | 1.0, 0.0 | Strength of `normal`, and large stains that hide the repeats |

| `LandLayer` (`Layers.open`: a land with four materials) | Default | |
| --- | --- | --- |
| `picture`, `size` | **necessary**, 2.5 | The color in RGB and the height in alpha, with no seam. Meters for one repeat |
| `tint`, `stain`, `rough` | 1, (0.72, 0.78, 0.74), 0.95 | The color, its large stains as a factor, and its roughness |
| `deep` | 0.05 | Meters from black to white in the height |
| `high`, `soft` | all heights, 1.2 | Where it comes by itself, and over how many meters it ends |
| `steep` | all slopes | The slope where it starts and where it is all: 0 is flat, 0.3 is 45 degrees, 1 is a wall |
| `wild` | false | True: it comes by itself at each height and slope. The map can still remove it |

| `Instance` | Default | |
| --- | --- | --- |
| `at`, `turn`, `scale` | 0, none, 1 | `turn` is a `Quat`, `scale` is a `Vec3` |
| `material` | gray | The answer of `s.material(..)` |
| `tint` | 1 | Multiplies the color |
| `data` | (1, 0, 0, 0) | For `surface` code. `x` multiplies the glow of the material |

Shapes: `box(w, h, d, bevel)`, `sphere(r)`, `capsule(r, length)`, `cylinder(r, h, top)` (a cone with a small `top`), `torus(r, tube)`,
`plane(w, d)`, `lathe(points)`, `extrude(outline, depth)`, `heightfield(w, d, columns, rows) { x, z => height }`, `tube(..)`,
`sweep(knots, sides, steps)` (a bar through points, each with its thickness). `shape.warp { p => .. }` bends, twists and mirrors, `shape.displace { p => .. }`
pushes along the normal, `shape.bounds()` gives its corners, and `bumps(p)` is soft noise. Models with parts: `skills/nullblood/references/model.md`.
`shape.add(other, at, turn, size)` makes one mesh from many parts. The middle of `box` and `sphere` is at 0. `tube` stands on 0.

`surface` code changes `*s` after the material: `color`, `metal`, `normal`, `rough`, `glow`, `occlusion`, `coat`, `alpha`, `mirror`, `air` (your own air in place of the fog: `rgb` is its light, and `a` is the part of the surface that it hides).
It reads `in`: `world`, `normal`, `view`, `distance`, `object`, `uv`, `data`, `pixel` and derivatives. It can call
`value_noise(vec2f)`, `fbm(vec2f, octaves)` and `hash21(vec2f)`, and it reads `frame.time.x`.
`leaf_look` makes a look with its own form: `fn bend` moves the vertices, `fn cut` makes holes, `fn through` lets light through a leaf:
`skills/nullblood/references/shaders.md`, "Leaves, flags and holes".

## Light that bounces

```blood
p.scene.set_probes(mut gpu, nullblood.r3d.Probes { at: v(0.0, 2.35, 0.0), size: v(9.4, 5.0, 10.4) })
p.scene.draw_extra(mut gpu, nullblood.r3d.probe_part)
```

Without this call the sky lights each surface, also in a closed room. With it, a room is dark until light comes in: through a door,
from a lamp, from a red wall in the sun. Call it before each `draw`, and the first time before `own_look`. Example: `games/labglow`.
Proof: `games/labglow/check.mjs`.

- A game that does not call it has no pipeline, no image and no shader for it.
- The scene draws itself into voxels when an object with a shadow moves. Each probe traces 64 rays through them in each frame.
  The longest side of the volume has 96 voxels and 16 probes, and 64 voxels and 10 probes at quality 0 and 1.
- Cost in `labglow` on the M3 Max, measured alone, total GPU time on against off: 3.92 against 2.96 ms at quality 2 and 2560 x 1440. At quality 1
  and 1902 x 1074 two runs gave 0.06 and 0.27 ms more. The phone is not measured. Memory from the sizes: about 9 MB, and about 2.5 MB at quality 1.
- Make the volume as small as the room. A wall must be thicker than one voxel, or light goes through it.
- Put each edge of the volume a little into a wall or the floor (one to two voxels). A probe below the floor sees the sky and gives bright lines.
- Use it for rooms, caves and courts. In an open desert (lab3d) the difference is small.
- The voxels know `Material.color` and `tint`, not the pattern and not `surface` code. Glass, `own_look` geometry and groups
  with no shadow do not stop light. A `Light` shines through objects as before: only its bounced light has shadows.
- Objects outside of the volume do not stop the light of the sun or the sky for the probes.
- A large change arrives in about half a second. A small one, below about 30% for a probe, is slower: about one second. The mean light of a reflection comes from the probes, so mirrors in a room show no detail
  that is not on the screen.

## Shadows of lamps

`lamp_shadows` selects the lamps with `shadow: true` whose light the camera can see, and gives each a place in the shadow map: a spot gets one square of
half the map, a lamp to all sides six squares of a quarter. The nearest come first. When there are too many, the last one fades out before
it loses its place. Each square draws again in each frame, so lamps and things can move. Quality 0 has hard edges, 1 and 2 have smooth edges, and quality 3 gets
softer with the distance to the thing. The picture of a scene without this call does not change.

- Set `radius` to the size of the glass: nothing nearer than this makes a shadow, so the lamp can stand in its own lantern.
- A group with many thousands of objects costs processor time for each square.
- A thin bar near the lamp makes a very wide shadow. Hang the lamp away from its pole.
- `own_look`: multiply each lamp by `lamp_shadow(k, world, normal, pixel)`, and call `s.lamp_shadows(mut gpu)` one time in `open` before `own_look`.
  Then the `shadow` part of `draw_own` and `Moment.Shadow(i)` also run for each square, with `i` from 3. `to_shadow` is correct for all of them.
- Example: `games/labcistern`. In a game: the lantern of the hero in `games/slumberfell/lamps.blood`.

## Water

`nullblood.r3d.Water` is a river, a lake or a flooded hall for a camera at any place. It has waves, the color of its depth, foam at the
edge, light patterns on the ground, the shine of the sun and the lamps, and reflections. Example: `games/labford` (a river) and `games/labcistern`
(a hall). The code is in `skills/nullblood/references/draw-3d.md`.

| `WaterLook` | Default | Effect |
| --- | --- | --- |
| `level` | 0.0 | Height of the surface |
| `deep` | dark green | The light of deep water. The colors that it does not have get lost first |
| `clear` | 2.5 | Meters that you can look into it. 0.1 to 10 |
| `waves`, `length` | 0.05, 4.0 | Height of the waves and length of the longest one, in meters |
| `ripple` | 0.5 | The small waves. 0 to 1 |
| `flow` | (0, 0.4) | Meters for each second, x and z |
| `foam`, `shore` | 0.6, 0.22 | Foam at the edge and on fast water, 0 to 1, and the depth at which it ends |
| `caustics` | 0.5 | Light patterns on the ground. 0 to 1 |
| `mirror` | 1.0 | Reflections. 0 to 1 |
| `reach` | 600 | The water ends here, meters from the camera |
| `from`, `to` | all | The part of the world with water: the smallest and the largest x and z |

The WGSL text for `Water.open` can have these functions. Each one is optional.

| Function | It gives |
| --- | --- |
| `fn water_bed(p: vec2f) -> f32` | Height of the ground at x, z. Quality 0 and 1 need it for the shore and the depth color |
| `fn water_flow(p: vec2f) -> vec2f` | The flow at a place, so that a river follows its bends. `water.flow.xy` is `WaterLook.flow` |
| `fn water_sky(way: vec3f) -> vec3f` | The light from a direction. Without it: the sky of the scene |
| `fn water_land(start: vec3f, way: vec3f) -> vec4f` | What a ray from the water hits: its color, and 1 for a hit. Hills and walls that are not on the screen |

- Quality 2 and 3 have the depth of the scene. There each solid thing has a shore, and the water reflects what is on the screen.
  Quality 0 and 1 know only `water_bed`: a stone or a post has no foam, and its reflection comes only from `water_land`.
- The water draws after all solid things and before glass. So a flame or smoke before it is correct, and glass in the water is not.
- `water.add_mirror(mut gpu, mut s, size)`: real reflections at each quality. The scene draws again from below the surface, with `size` of the width and
  height. The water needs it most at quality 0 and 1. Geometry that is not in the scene goes into the mirror with `part_with`.
- The camera must stay above the surface. There is no picture from below.
- Waves are only a picture. For a thing that floats, use small waves and a slow sine.
- `Water.open` compiles its pipeline. Open it after the first `lamp_shadows`, if the scene has them.

## A second camera

`nullblood.r3d.Eye` draws the scene again from another place: the other half of a split screen, a map from above, a mirror, a screen on a wall, or an item in
a menu. Examples: `games/labford` (map and split screen) and
`games/labcost` (a screen in the court). The code is in `skills/nullblood/references/draw-3d.md`.

| Part | Effect |
| --- | --- |
| `Eye.open(mut gpu, mut s, part)` | One time in `open`. `part` is its place on the canvas, and its size gives the number of pixels |
| `Eye.open_picture(mut gpu, mut s, width, height)` | In place of `open`: a picture for a look, with this number of pixels |
| `eye.camera`, `eye.part` | Change them in any frame. A new size of `part` makes new images, so do not change the size in each frame |
| `eye.on` | False: it draws nothing and costs nothing. Its picture stays |
| `eye.part_with(mut s, mut gpu, m, parts)` | In `draw_extra`. `parts` draws the water and own geometry in its picture |
| `eye.show(mut gpu, s)` | After `draw`: puts the picture on the canvas with the bloom and the colors of the scene, or with `eye.grade` |
| `eye.view()` | The picture in linear light, for the bind group of a look. Use it with `open_picture`: then it is always the same image. The picture can show its own screen, with the picture of the last frame |
| `eye.depth()` | The depth of its picture, 0 where it has nothing. Only in a scene with a prepass |
| `s.seen_in`, `eye.views` | One bit for each view. A group keeps the `s.seen_in` of its start (1: the scene and its shadows), and an eye shows the groups with a bit of its `views` (1). So a small picture can have a few things only, or a simple form of a thing |

- Split screen: set `s.part` to one half and call `s.resize`. Give the other half to the `Eye`. The two views then cost about as much as one full picture.
- It shares the shadow maps of the first camera. So the shadows of the sun end where `Sun.reach` of the first camera ends, and a lamp has a shadow only
  if the first camera can see its light.
- It has no TAA, contact shadows, occlusion or screen reflections. `show` smooths its edges.
- Dense meshes show only the clusters that the first camera selected. `Mesh` levels also follow the first camera. A dense mesh shows only if its `seen_in` has bit 1.
- The water of `nullblood.land` mirrors the sky and the banks at each level. `nullblood.land.Mirror` adds large things to it at ultra, but not on a phone or a tablet: `engine/land/mirror.blood`, example `games/slumberfell/land.blood`.

## Lines

| Call | |
| --- | --- |
| `shape.lined()` | The mesh of this shape can have a line. It keeps 8 bytes more for each vertex, and a skin keeps 16. In `mesh_levels`, each level needs it. Also in `skin` and `skin_with` |
| `s.set_line(group, Line { width, color, reach })` | The line around each thing of the group |
| `s.set_hidden_line(group, Line { width, color, reach, rank })` | The line around the parts that something hides |
| `s.set_cover(group)` | For the hidden lines, a group with holes is solid |

- The line is the mesh once more, a little wider and inside out. It goes out along one normal for each place, so a sharp corner has no gap.
- `set_line` is one more draw call, and two in a scene with a prepass. `set_hidden_line` is two more, and three if a lower `rank` comes after it. A cover is one more. A group with both lines draws its usual line once more at the end, so glass or water in front of the group does not tint that line.
- The hidden lines come last in the scene pass if the scene has no prepass (quality 0 and 1). With a prepass (quality 2 and 3, and `open(mut gpu, true)`) they have a pass of their own on a copy of the depth, before the TAA. There, effects of the stage `Over` draw after them and can cover them.
- A scene with no line makes no pipeline, buffer or image for it.
- What hidden lines cost on a modern iPhone, in Safari, in ms for one picture at 1902 x 1074. Measured on 2026-12-31 with `games/lablines` of commit c960b48b, in one visit.
  The ways took turns, and each number is the middle of 6 values. The figures stand behind walls:

  | Quality | No line | A hero, 30,000 triangles | The hero and eight enemies of 25,000 |
  | --- | ---: | ---: | ---: |
  | 1 medium | 2.76 | 2.77 | 2.92 |
  | 0 low | 2.57 | 2.58 | 2.70 |

  The 6 values of one way differ by up to 0.11 ms, so the line of one hero is too small to measure. A hero under leaves takes 3.19 ms with no line, 3.20 with the line and
  3.18 with `set_cover` at medium: also no difference. The pictures were drawn one after the other with no pause. In a game that runs at 60 pictures a second the
  phone lowers the clock of its GPU, so the same work takes more ms there. Later repairs of the lines are not in this commit. One of them can add one draw to the hero.
- How to use them, and what they cannot do: `skills/nullblood/references/draw-3d.md`. Example with each hard case: `games/lablines`.

## What each level draws

| Quality | Edges | Sun shadow | More passes |
| --- | --- | --- | --- |
| 0 low | 4 samples, or 1 and a filter in WebKit | 1 map, hard | none |
| 1 medium (phone) | the same | 2 maps, smooth | none |
| 2 high | TAA | 3 maps, smooth | AO, contact shadow, reflections, light shafts, bloom |
| 3 ultra | TAA | 3 maps with 4 times the pixels, soft with distance (smooth for a sun of `width` 0) | the same |

- The values of each level are in one place: `engine/gfx/graphics.blood` (`gpu.graphics`).
- `Scene.open(mut gpu, true)`: quality 0 and 1 use TAA and can have the passes of quality 2. They keep their small maps.
- `Scene.open(mut gpu, false, true)`: the detail picture has one more layer, `crag`, with flat broken faces. `nullblood.land` needs it for its cliffs. It is 1.4 MB at quality 1.
- `Scene.open_plain(mut gpu)`: each quality draws one pass with 4 samples (1 and a filter in WebKit) and has no screen passes. It keeps its shadow maps.
  Use it when pipelines of the game draw most of the image. At 2560 x 1440 the 4 samples use about 177 MB.
  In WebKit, a mirror of the water and the picture of a second camera on a wall have no filter: their edges are hard.
- `own_look(mut gpu, label, code, buffers, layout, cull)` makes pipelines for geometry that is not in the scene.
  `draw_own(mut gpu, prepare, shadow, solid, layers, extra)` draws it in each shadow pass and in the scene pass. `prepare` is for
  compute shaders, which read the matrices in `frame_buffer()`. `scene.blood` gives the entry points and the light functions.
- The scene makes the prepass when it first needs a screen pass. If `smooth`, `soft`, `contact`, `touch`, `reflections` and
  `shafts` are all off before the first `draw`, there is no prepass and the frame costs less. Water and effects set `soft`.
- Groups that follow each other and use the same mesh, shader and shadow flag become one draw call. The CPU culls a small block and
  the GPU culls a block with more than 4096 objects. Both use the same rules.
- `s.regroup(look, group)` gives a look other resources during play and compiles nothing. After it, the game can free the old ones, also in the same frame.
  All looks with the same `layout` get the group.
- All looks go into one shader, because Safari needs about 0.3 s for each different one. Keep looks small.
  Looks from `leaf_look` have their own shaders, one for each set of these functions.
- Clouds, flames and sparks need no material: write `fn glow(in: SurfaceIn) -> vec4f` in place of `surface`. It gives light and
  alpha. These looks share a second, small shader with no sun, lamps or shadows. Return `vec4f(0)` early where nothing shows.
- In play, a scene without screen passes draws fewer pixels when frames come late (`engine/gfx/pace.blood`). Take the size from
  `frame.size`, not from the canvas. The light of the sky needs 8 frames after a change, and `cut` makes it correct at once.
- Glass keeps the order of its groups and instances. Sort them back to front.

## Zones

A zone is a part of the scene that comes and goes during play. The other meshes and groups stay as long as the scene.

| Call | |
| --- | --- |
| `s.open_zone()` | An empty zone. It is not in the picture |
| `s.mesh(shape, zone)`, `s.mesh_levels(shapes, zone)` | A mesh of the zone |
| `s.group(mesh, list, look, shadow, zone)`, `s.place(mesh, one, look, shadow, zone)` | A group of the zone. With a mesh of the zone it is in the zone without the last argument |
| `s.show_zone(zone)` | All of it is made. It shows from the first frame that has all its meshes on the GPU, and never a part of it |
| `s.show_zone(zone, false)` | Out of the picture, and still in memory. A hidden zone has no draw call and no shadow, so make it early and show it late |
| `s.zone_ready(zone)` | True if it is in the picture. The frame is not the same on each device, so no rule of the game can use it |
| `s.free_zone(zone)` | Gives all memory back. The ids of its meshes and groups are dead: a call with one ends the game and says why |

- During play a frame sends 1 MB of the meshes of zones. In a capture and before the first frame, all of it goes at once.
- The scene keeps no copy of the points of a mesh after the upload. Skins and dense meshes cannot be in a zone: they share buffers that only get longer.
  A skin has 92 bytes for each point on the GPU, and 108 with `lined()`. A new one during play sends 36 or 44 of them, and nothing of the others.
- Materials and looks stay with the scene. Pictures: `nullblood.gfx.Shelf`, and `nullblood.gfx.Paintings` for a large one. How to use all of it for one place: `skills/nullblood/references/large-worlds.md`.
- Example: `games/labplaces`. `bench/worlds/run.mjs places` measures it.

## Dense meshes

`s.dense(shape)` makes a mesh for shapes with very many triangles: a carved statue, a scan, a rock. Use it as each other mesh.
Draw the scene with `s.draw_extra(mut gpu, nullblood.r3d.dense_part)`.
At load it splits the shape into clusters of 128 triangles and makes lighter levels of them. In each frame the GPU selects
clusters for the camera and for each shadow map. The cost follows the pixels and not the source triangles.

- `s.dense = nullblood.r3d.DenseSettings { limit, shadow, occlusion }`. `limit` is the largest error of the shape in pixels.
  `shadow` multiplies it for the shadow maps. `occlusion` skips what is behind other things, at quality 2 and 3.
- The triangles must share their vertices. `Shape.position(i)` and `Shape.uv(i)` read a vertex of it. `Shape.triangles()` gives their number, `s.dense_size(mesh)` the clusters and levels.
- `s.dense_count(mut gpu)` gives what the GPU drew some frames before. `lost` above 0 means that a list was full and
  a part of the picture is missing: use a larger `limit`. A view can have 65,536 clusters.
- It makes the tree at load. A statue of 496,000 triangles needs 2.4 s in Safari on the Mac, with the time to carve it. `mesh_levels` is better below about 20,000 triangles.
- All dense groups use looks with the same `layout`, and no glass. Dense meshes have no holes and no wind: `cut` and `bend` do not work on them. `in.uv` is the number of the cluster and its level.
- A scene with no dense mesh makes none of these buffers, pipelines and passes, and its download has none of their code.

## Parts that a game names

Dense meshes, skins, guises, probes and glass that reads the picture are not in the download of a game that does not name them. `Scene.draw` stops a scene
that has one of them. Use `s.draw_extra(mut gpu, ..)` with `nullblood.r3d.dense_part`, `skin_part`, `guise_part`, `probe_part` or `behind_part`.
`draw_with`, `draw_own` and `draw_post` take the parts as their last argument: `nullblood.r3d.no_part` for none.
`engine/r3d/extra.blood` shows how to name two parts and how to add one.

Example: `games/labhall`. Measurements: `docs/research/dense.md`. Test for holes: `bench/dense-holes.mjs`.

## Limits

One pose for each skin. 256 bones for each skin. 4096 looks. 64 lights; the nearest 8 spots or 5 lamps to all sides have shadows. Dense meshes make no shadow of a lamp. One volume with bounced light.
