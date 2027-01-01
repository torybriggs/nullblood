# Tincture, glass: glass, ice, drinks and hot air

Contents: ready looks, a bottle, a look of your own, limits and cost.

These looks show the picture behind them: they bend it, soften it or shake it. The engine copies the solid scene one time for all of them, and only in a frame
in which the camera sees one. They work at each quality.

```blood open
let glass = s.glass_look(mut g, nullblood.r3d.Glass { thick: 1.0 })
let _ = s.place(s.mesh(nullblood.r3d.sphere(0.5)), nullblood.r3d.Instance {}, glass, false)
let frosted = s.glass_look(mut g, nullblood.r3d.Glass { rough: 0.35, thick: 0.05, round: 0.0 })
let pane = s.place(s.mesh(nullblood.r3d.box(1.0, 1.2, 0.05, 0.01)), nullblood.r3d.Instance { at: math.Vec3.new(2.0, 0.6, 0.0) }, frosted, false)
```

Draw the scene with the part for it, in place of `s.draw(mut g)`. With a skin too, call `skin_part` and `behind_part` in one function:

```blood open
s.draw_extra(mut g, { mut s, mut g, m => { nullblood.r3d.skin_part(mut s, mut g, m); nullblood.r3d.behind_part(mut s, mut g, m) } })
```

| Look | What it is |
| --- | --- |
| `glass_look(mut g, Glass { .. })` | Thick glass, water drops, crystal. `rough` 0 is clear and 0.35 is frosted. `thick` is the width of the thing in meters. `round` is 1 for a ball and 0 for a pane |
| `ice_look(mut g, size, tint)` | Ice with cracks and a white cloud inside. `size` is the width of the block in meters |
| `drink_look(mut g, color, deep, glow)` | A drink with a flat top that can lean |
| `heat_look(mut g, power)` | Hot air, for a plane that looks at the camera |
| `pane_look(mut g, tint)` | A thin wall: a bottle, a lamp, a window. It bends nothing and needs no copy |

`s.set_glass(look, Glass { .. })` changes a glass in any frame.

## A bottle with a drink

The drink is a mesh that is a little smaller than the bottle and goes up to its neck. `drink_top` says where its top is: give it in each frame.
Make the group of the bottle after the group of the drink.

```blood open
let wine = s.drink_look(mut g, nullblood.r3d.rgb(0xE0392B), 0.16)
let middle = math.Vec3.new(0.0, 0.2, 0.0)
let drink = s.group(s.mesh(nullblood.r3d.cylinder(0.09, 0.4)), [nullblood.r3d.Instance { at: middle, data: nullblood.r3d.drink_top(middle, 0.3) }], wine, false)
let bottle = s.group(s.mesh(nullblood.r3d.cylinder(0.10, 0.42)), [nullblood.r3d.Instance { at: middle }], s.pane_look(mut g), false)
```

When the bottle moves, let the lean follow as a spring: `games/labglass/world.blood` has the eight lines. The top then swings, and the drink has a weight.

## A look of your own

`s.behind_look(mut g, code)` makes a glass look that can call these:

- `scene_behind(at, soft) -> vec3f`: the light of the scene behind it. `at` is a place in the picture, 0 to 1. `soft` is 0 to 1.
- `behind_at(in, normal, thick, bend) -> vec2f`: the place that the camera sees through `thick` meters. `bend` is 1.33 for water and 1.5 for glass.

```blood open
let jelly = r"
fn surface(in: SurfaceIn, s: ptr<function, Surface>) {
    (*s).glow = scene_behind(behind_at(in, in.normal, 0.2, 1.2), 0.1) * vec3f(0.3, 1.0, 0.4);
    (*s).color = vec3f(0.02, 0.1, 0.03);
    (*s).alpha = 1;
}
"
let _ = s.place(s.mesh(nullblood.r3d.sphere(0.5)), nullblood.r3d.Instance {}, s.behind_look(mut g, jelly), false)
```

Put the picture in `glow` and keep `alpha` at 1, because the look draws the scene again. A `glow` look can have soft edges with its alpha.

## Limits

- The picture has the solid things only, and the water if its part comes before `behind_part`. Glass, smoke and particles do not show through these looks. `pane_look` shows them.
- The picture has only what the camera sees. A glass ball shows the sky for the places outside of it.
- At quality 0 and 1, a thing that stands before the glass can show in it at its border.
- A second camera and a mirror (`Eye`) show the picture of the main camera in these looks. Hide the glass there with `Scene.seen_in`.
- An `own_look` cannot read the picture.
- A look that reads the picture cannot have a bind group 3 of its own.
- The scene must draw with `behind_part`, and only then is its code in the download. `pane_look` alone does not need it.
- Hot air works in motion, a few meters from the camera, before things with clear straight edges. Before sand, grass or the sky, and far away, nobody sees it.
- They have no shadow. Give `false` for the shadow, as above.

Example: `games/labglass`. The code: `engine/r3d/behind.blood`.
