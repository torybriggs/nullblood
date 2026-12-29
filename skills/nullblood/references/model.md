# Models: a 3D object in code or in Blender

Contents: code or a file, the loop, a prop, shapes, soft forms from a field, parts and marks, a body that moves, triangles, Blender, common faults.

| The object | Make it |
| --- | --- |
| A prop, a building, a ruin, a tool, a tree, stones | In code: `nullblood.model.Model` |
| A creature or a person that the code moves (steps, hands on things, cloth) | In code: a skin with bones (`games/slumberfell/models/hero.blood`) |
| A face, a statue, a soft form | In code: a distance field with `nullblood.model.solid` |
| An animal or a person with clips, painted pictures, a form that a person must shape by hand | In Blender: the section "Blender" |
| A person or a face that must look like a concept | One of these ways, and the squares of `likeness.md` |
| A model that you have | A `.glb` file (`assets.md`). `tools/blender x.glb` checks it |

## The loop

1. Write `pub fn lantern() -> nullblood.model.Model` in your game. The foot is at y = 0, the front looks to +Z, in meters.
2. `tools/model lantern` builds it and makes `.build/model/lantern.png`: three quarters, front, side and above, with a rod in red and white
   bands, the size, the triangles and the draw calls. Give more names in one call: it builds one time. A model with its own look: `m.code = LOOK`, and the tool shows it with that surface code. A game gives the look to `open`.
3. Open the picture. Write down the worst thing that you see. Repair that thing. Do this three times or more: the first version is never good.
4. `--night` shows one warm lamp. `--quality 1` is the picture of a phone. `--view 0` is one large view. `--list` gives all names.
   `--turn` shows eight sides with no perspective in squares with names. `--ref FOLDER` puts a concept beside them: `likeness.md`.
5. Look at it in the game also, at the distance of the player.

## A prop

```blood items
fn at(x: f32, y: f32, z: f32) -> math.Vec3 { math.Vec3.new(x, y, z) }

/// A wall lamp, 0.5 m high. Its lid turns. The game puts its light at the mark `flame`.
pub fn wall_lamp() -> nullblood.model.Model {
    let m = nullblood.model.Model.new()
    let iron = m.paint("iron", nullblood.r3d.Material {
        color: nullblood.r3d.rgb(0x2E3236), second: nullblood.r3d.rgb(0x6A3B22), mottle: 0.35, metal: 0.6, rough: 0.55, finish: .Metal, size: 0.5
        wear: 0.4, worn: nullblood.r3d.rgb(0x7C8288)                   // edges that hands made bright
    })
    let glass = m.paint("glass", nullblood.r3d.Material { color: nullblood.r3d.rgb(0xF2B765), rough: 0.2, glow: nullblood.r3d.rgb(0xFF9226).scale(2.6) })
    // A profile that turns around the y axis: x is the radius, y is the height. Six sides give flat panes.
    let foot = [math.Vec2.new(0.0, 0.0), math.Vec2.new(0.10, 0.0), math.Vec2.new(0.11, 0.02), math.Vec2.new(0.08, 0.05), math.Vec2.new(0.0, 0.05)]
    m.add(iron, nullblood.r3d.lathe(foot, 6))
    m.add(glass, nullblood.r3d.lathe([math.Vec2.new(0.07, 0.05), math.Vec2.new(0.085, 0.17), math.Vec2.new(0.075, 0.28)], 6))
    // A bar through knots, each with its own thickness: arms, horns, roots, pipes, straps.
    m.add(iron, nullblood.r3d.sweep([
        nullblood.r3d.Knot { at: at(0.0, 0.36, -0.20), radius: 0.018 }, nullblood.r3d.Knot { at: at(0.0, 0.50, -0.12), radius: 0.014 }
        nullblood.r3d.Knot { at: at(0.0, 0.46, 0.0), radius: 0.010 }, nullblood.r3d.Knot { at: at(0.0, 0.40, 0.0), radius: 0.008 }
    ]))
    // All that comes after `part` turns around this point.
    m.part("lid", at(0.0, 0.29, -0.08))
    m.add(iron, nullblood.r3d.lathe([math.Vec2.new(0.0, 0.28), math.Vec2.new(0.10, 0.28), math.Vec2.new(0.05, 0.36), math.Vec2.new(0.0, 0.40)], 6))
    m.mark("flame", at(0.0, 0.15, 0.0))
    m
}
```

```blood open
let lamps = wall_lamp().open(mut s)                                // one time
let copies = [nullblood.r3d.Instance { at: math.Vec3.new(0.0, 2.0, 0.0) }, nullblood.r3d.Instance { at: math.Vec3.new(3.0, 2.0, 0.0) }]
lamps.show(mut s, copies)                                          // when the copies change
lamps.turn(mut s, "lid", copies, [math.Quat.from_rotation_x(-0.6), math.Quat.IDENTITY])        // after `show`
for flame in lamps.marks("flame", copies[0]) { s.lights.push(nullblood.r3d.Light { at: flame, color: nullblood.r3d.rgb(0xFF9A40), power: 3.0, range: 6.0 }) }
```

- One draw call for each part with one paint. The number of copies does not change that.
- `Instance.data.x` multiplies the glow: 0 is a lamp that is off.
- `prop.put(mut s, "arm", places)` puts one part at its own places, for stones or limbs that the game moves one by one. `at` is the place of its pivot.

## Shapes

`nullblood.r3d` has `box`, `sphere`, `capsule`, `cylinder`, `torus`, `lathe`, `extrude`, `tube`, `heightfield`, `sweep`. Then change the shape:

- `shape.warp { p => .. }` moves each point: bend, twist, taper, mirror. It makes the normals again. A straight box needs steps between its ends to
  bend, so use `tube` or `solid` for a strong bend.
- `shape.displace { p => .. }` pushes along the normal, in meters. `nullblood.r3d.bumps(p.scale(5.0))` is soft noise from -1 to 1.
- Nothing real is exact. Give each block its own seed, a small turn and a chip. Give each edge a bevel, because an edge catches the light.
- Blocks with dark joints, a line that comes out, and a foot that is wider than the wall make a building. A flat box does not.

## Soft forms from a field

A field gives the distance to the surface: below 0 is inside. `solid` makes the mesh. It is the way to a face, a hand, folded cloth or a stone.

```blood items
fn idol() -> nullblood.r3d.Shape {
    nullblood.model.solid(math.Vec3.new(-0.6, -0.1, -0.6), math.Vec3.new(0.6, 1.5, 0.6), 0.04) { p =>
        let body = nullblood.model.egg(p, math.Vec3.new(0.0, 0.5, 0.0), math.Vec3.new(0.35, 0.5, 0.3))
        let head = nullblood.model.ball(p, math.Vec3.new(0.0, 1.1, 0.05), 0.22)
        let q = math.Vec3.new(p.x.abs(), p.y, p.z)                 // both sides are equal
        let eye = nullblood.model.ball(q, math.Vec3.new(0.08, 1.14, 0.25), 0.05)
        nullblood.model.cut(nullblood.model.join(body, head, 0.10), eye, 0.02)    // the last number is the soft edge
    }
}
```

- The box must hold the full shape, or it has a hole. `cell` (the last number) decides the triangles: half of it gives four times as many.
- A thing that is thinner than two cells disappears. Make thin things with `sweep`.
- `cut(a, b, soft)` removes the part where `b` is below 0. `nullblood.model.rod(p, a, b, first, second)` is a limb.
- A large form in the middle of a game: `nullblood.model.Carving` does the same work a part in each tick, so no frame is late. Example: `games/head/form.blood`.
- A form with more than about 50,000 triangles goes to `s.dense(shape)`. Example: the giant of Slumberfell, `games/slumberfell/models/giant.blood`.

## A body that moves

Give each vertex its bones when you add the piece, so a sleeve does not follow the chest. `nullblood.r3d.knee` finds an elbow or a knee between two ends.
Cloth is a net of points for the picture only, and each point is a bone. Keep it out of the rules. All of it is in `games/slumberfell/models/`
(`body.blood`, `hero.blood`, `cloak.blood`), and `games/labforge` shows it.

## Triangles

| Object | Triangles |
| --- | --- |
| A prop that repeats 20 times or more | 300 to 3,000 |
| A prop near the camera | 2,000 to 10,000 |
| The hero | 6,000 to 30,000 |
| A thing as large as a hill | `s.dense`, 50,000 or more |

These are the counts of the models of Slumberfell, not limits that a test found. The shadow draws them again for each part of the shadow.

## Blender

Blender is optional. The game needs only the `.glb`, and no check and no merge needs Blender.

| You have | Command | You get |
| --- | --- | --- |
| A Blender file | `tools/blender owl.blend --to games/<game>/assets/owl.glb` | The `.glb`, a report and a picture |
| A Python script that makes the scene | `tools/blender owl.py --to games/<game>/assets/owl.glb` | The same. An agent works this way: the source is text |
| A `.glb` from another place | `tools/blender fox.glb` | The report and the picture |
| A model in code | `tools/blender slumberfell.models.lamp --to lamp.blend` | A new file that you open in Blender. It never replaces one |

- The picture is `.build/blender/<name>.png`. `--clip Look` shows four moments of a clip. `--night`, `--quality`, `--view`, `--turn` and `--ref` are as in `tools/model`.
- The report gives the size in meters, the triangles, the draw calls, the bones and the clips. A line with `!` is a thing to repair.
- `--watch` makes the file again after each save. With `tools/serve <port> --live` and `?live` the open page of the game then loads the new model.
- Export with this tool and not with the menu of Blender: it has the correct settings.
- To show the model: `assets.md`, "Models". Example: `games/labmodel/source/owl.py` has a picture, a normal map, bones and one clip.
- From code to Blender, the pattern of a material (`finish`, `mottle`) does not go: the file has the mean color. A part keeps its pivot, a mark is an empty.
- A model has no way back from Blender to Blood code: after a change in Blender, the `.glb` is the model.
- Empties do not become things of a level. Place things with `levels.md`.

In Blender:

1. One unit is one meter. The foot is at Z = 0, and the front looks to -Y (the view "Front", numpad 1). In the game that is +Z.
2. Apply the scale (Ctrl+A) of each object before you add bones.
3. Use one Principled BSDF for each material: color, metal, roughness, emission, normal map. Bake each pattern of Blender (Noise, Wave) into a picture.
4. Each vertex needs a bone, and 4 bones at most. The engine has no shape keys.
5. Each action is a clip, and its name is the name for `models.show`. A clip that repeats has the same pose at its first and last frame.
6. A picture of 1024 x 1024 is sufficient. One picture for the full model (an atlas) makes one draw call for each object.

## Common faults

| You see | Cause |
| --- | --- |
| A flat, cheap look | No second color, no wear, no bevel. Give the material `mottle`, `second`, `finish`, `wear` |
| Stripes around a round thing | `finish: .Wood` or `.Brushed` with a wrong `size`. Use `.Stone` or a smaller `size` |
| A part is only a thin ring | The arguments of `cut` have the wrong sign |
| A hole or a flat face at the side of a `solid` | Its box is too small |
| Hard elbows in a branch | Too few knots: `sweep` needs one before and one after each bend |
| Two surfaces that flicker | They are at the same place. Move one by 2 mm or more |
| The model from Blender is gray or white | Its color comes from a pattern of Blender. Bake it into a picture |
| The model from Blender lies down or looks away | It was turned before the export. The front is -Y and up is Z. Apply the rotation |
| One part of a body stays behind | Its vertices have no bone. The report gives their number |
| Black metal | It has nothing to reflect: a sky or a lamp |
