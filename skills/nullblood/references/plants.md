# Trees, grass, flags and wind

Contents: a wood in ten lines, the kinds, grass that bends, flags and fences, the wind, leaves in your own shader, models with holes, the cost.

`nullblood.plant` grows trees and grass in code and moves them in the wind. There is no file and no shader in the game. Example: `games/labgrove`.

## A wood in ten lines

```blood open
let green = nullblood.plant.Plants.open(mut g, mut s)                 // one time
let maple = green.tree(mut s, nullblood.plant.Tree { kind: .Maple, height: 8.0, seed: 3 })
let spots: Vec<nullblood.plant.Spot> = []
for i in 0u32..40 {
    let turn = i.to_f32() * 2.4
    let far = 6.0 + i.to_f32() * 0.8
    spots.push(nullblood.plant.Spot { at: math.Vec3.new(turn.cos() * far, 0.0, turn.sin() * far), turn, size: 0.8 + 0.4 * turn.sin().abs() })
}
let _ = green.put(mut s, maple, spots)                            // two draw calls for all 40
let _ = green.meadow(mut s, nullblood.plant.Meadow { wide: 30.0, deep: 30.0 }) { _, _ => nullblood.plant.Ground { y: 0.0 } }
```

- Keep `green` in the picture: the wind and the treads need it.
- `s.time` moves the leaves. Set it in each `draw`. Two captures with the same time are equal.
- `kind`: `.Oak`, `.Maple`, `.Birch`, `.Pine`, `.Willow`, `.Bush`. `height` 0 is the usual height. `seed` gives another tree of the same kind.
- `leaf` and `other` are the two colors of the leaves, and `bark` is the wood. `full: 0.0` is a winter tree.
- A wood looks real with 3 to 5 trees that you put many times, each spot with its own `turn`, `size` and `tint`.
- `green.tree` takes some milliseconds. Call it in `open`.
- `green.put` gives the groups (wood, then leaves). To remove a tree, use `s.set(group, [])`. A change of the wind shows it again.

## Grass

`meadow` asks for the height of the ground and for the grass at each place, from 0 (a path) to 1.

- `tall`, `thick`, `color`, `other`, `flowers`, `petals`, `more_petals` and `ears` change its look. Use the color of the ground below it.
- `green.tread(mut g, [math.Vec4 { x, y, z, w: 0.7 }])` in each `draw` presses the grass down around a hero: the place of the feet and a radius. 8 at most.
- Grass casts no shadow, and it gets shadows.

## Flags, cloth and fences

```blood open
let red = s.material(nullblood.r3d.Material { color: nullblood.r3d.rgb(0xB03A20), rough: 0.9 })
let green = nullblood.plant.Plants.open(mut g, mut s)
let _ = green.cloth(mut g, mut s, nullblood.plant.Cloth { wide: 1.6, high: 0.9, material: red }, [nullblood.plant.Spot { at: math.Vec3.new(0.0, 3.0, 0.0) }])
let _ = s.place(s.mesh(nullblood.plant.fence([math.Vec3.ZERO, math.Vec3.new(4.0, 0.0, 1.0)])), nullblood.r3d.Instance { material: red })
```

- `hold: .Left` is a flag: it goes from its pole to +X. `hold: .Top` is a cloth that hangs below its place. `loose: 0.3` is a heavy rug.
- `green.printed(mut g, mut s, art, cloth, spots)` is a cloth with a picture from a file. `art` and the material come from `nullblood.r3d.Pictures` (`assets.md`).
- `fence(points)` is one `Shape`. Put the points on the ground.

## Wind

`green.blow(mut s, math.Vec3.new(1.0, 0.0, 0.4))` changes the wind for all plants and cloth. The length is the strength: 0 is still, 1 is a fresh wind, 2 is
a storm. It writes each instance, so call it when the wind changes, and not in each frame for thousands of trees. Gusts go over the land by themselves.

## Leaves in your own shader

For a forest with its own culling. `nullblood.plant.WIND` has `gust`, `plant_bend` and `leaf_flutter`. `nullblood.plant.LEAF` has `leaf_texel`, `leaf_cover` and
`leaf_light`. The parameters are in `engine/plant/leaf.blood`.

```blood items
const FOREST: str = r"
fn bend(in: BendIn) -> vec3f { return in.world + plant_bend(in.world, in.root, in.data.yz, 8.0, in.time, in.seed); }
fn cut(in: CutIn) -> f32 { return leaf_cover(leaf_texel(in.uv, in.uv_dx, in.uv_dy, 4), in.uv_dx, in.uv_dy); }
fn through() -> f32 { return 0.65; }
fn matte(in: SurfaceIn, s: ptr<function, Surface>) { (*s).color *= 0.6 + 0.8 * leaf_texel(in.uv, in.uv_dx, in.uv_dy, 4).r; }
"
```

```blood open
let layout = g.bind_layout("forest", nullblood.plant.leaf_slots())    // group 2, bindings 0 and 1. Your own start at 2
let group = g.bind_group("forest", layout, nullblood.plant.leaf_binds(mut g))
let look = s.leaf_look(mut g, "${nullblood.plant.WIND}${nullblood.plant.LEAF}$FOREST", 1.5, true, false, .Some(layout), .Some(group))
```

Kinds of leaf: 0 broad, 1 small and round, 2 needles, 3 long, 4 maple. A crown looks soft when the normals of its cards point out of the crown.

## Models with holes

`nullblood.asset.Models` keeps alpha (`MASK`, and `BLEND` as holes), two sides and the colors of the vertices. The file decides, and the game does nothing. If a
material has pictures, only the brightness of its vertex colors stays.

## The cost

Measured on a MacBook in Chrome, with the GPU alone, in `labgrove`: 520 trees and 60 × 60 m of grass. Median of 600 frames.

| 3D picture | All | No trees | No grass | 4,200 trees |
| --- | --- | --- | --- | --- |
| 764 × 1160, quality 1 | 0.87 ms | 0.43 | 0.66 | not measured |
| 2560 × 1440, quality 2 | 4.7 ms | 3.0 | 4.2 | 6.2 |

- Phone cost not verified.
- The shadow of the trees is the largest part. A smaller `s.sun.reach` helps most, and then fewer trees near the camera.
- 4,200 trees also need 5.6 ms of processor, because the scene looks at each instance. For more than 2,000 use your own culling.
- Trees have 4 levels of detail and grass has 4. The last level of a tree has 90 cards or less.
- The trees and the grass need three shaders. A cloth is one more. A game without plants has none of this.
