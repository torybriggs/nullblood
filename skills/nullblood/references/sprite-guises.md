# Tincture, sprite guises: flash, outline, fire, other colors, and your own WGSL

Contents: the fields, other colors, pixel art, a figure of many parts, a look of your own, limits, cost.

A guise is what a sprite wears for a time: a hit flash, a line around it, fire that eats it, the colors of another team. It lies over the
picture, and the picture in the atlas stays as it is. In 3D the same idea is `Scene.guise` (`guises.md`).

```blood open
let atlas = nullblood.r2d.Atlas.new(64)
let gem = atlas.paint(32, 32) { x, y => nullblood.r2d.Color { r: 0.3, g: 0.8, b: 0.9 + 0.1 * y, a: if x.abs() + y.abs() < 0.9 { 1.0 } else { 0.0 } } }
let c = nullblood.r2d.Canvas.open(mut g, atlas)
c.open_guises(mut g)                                                  // one time, in `open`
```

```blood draw
let atlas = nullblood.r2d.Atlas.new(64)
let hero = atlas.paint(16, 16) { _, _ => nullblood.r2d.WHITE }            // in your game this is in `open`
let since_hit = w.t.to_f32() * nullblood.DT
let flash = std.num.clamp(1.75 - 15.0 * since_hit, 0.0, 1.0)              // white for three ticks, and gone after four more
let hurt = p.c.guise(nullblood.r2d.Guise { flash, outline: 1.0, outline_color: nullblood.r2d.GOLD })   // after `begin`
p.c.sprite(hero, 0.0, 0.0, 16.0, 16.0, nullblood.r2d.Style { guise: hurt })
```

`guise` is a field of `Style`, so it works with everything that draws a sprite: `sprite`, a sheet, and a picture of `nullblood.draw`. A `panel` is nine
sprites, so give it only a flash, a silhouette or other colors. A guise also works with `push`, layers, `lit` and `bevel`, in the HUD, in a clip and in a group.

| Field | What it does |
| --- | --- |
| `flash`, `flash_color` | One flat color. For a hit, hold it at 1 for three ticks and then drop it to 0 in about four. A slow fade looks like fog |
| `silhouette`, `silhouette_color` | One flat color that stays: a hero behind a wall, a prize that nobody has yet. The alpha of the color counts |
| `outline`, `outline_color` | A line around it, in units of the canvas. In the world a color above 1 glows. The HUD has no bloom |
| `dissolve`, `edge_color`, `edge`, `size`, `seed` | It burns away: 0 is whole, 1 is gone. `size` is the size of the holes. Give each enemy its own `seed`, or all of them burn with the same holes. With `time` the rim flickers |
| `wave`, `wave_size`, `wave_root`, `time` | It bends from side to side, as under water. `time` moves it. With `wave_root: 1.0` its feet stay on the ground, and its head follows a moment later |
| `pixels` | Large pixels, in units of the canvas. From 4 to 0 in a second it comes into focus |
| `recolor`, `recolor_amount` | Other colors, see below. From 0 to 1 in half a second a thing freezes |
| `look`, `values` | Your own WGSL, see below |

- Amounts go from 0 to 1, and all fields work together. Change them in any frame: no shader compiles.
- Make a guise in each frame, after `begin`. One from the last frame has the wrong values. One guise for many sprites is best.
- A player who asks for less motion gets a weaker flash, no wave, and a `time` that stands still, also in a look of your own. Only a movement that
  you put into `values` needs a check of `g.motion`.
- Lengths grow with `push`, so a sprite that you squash has a thinner line on one side.
- A strong flash many times in a second can hurt people with epilepsy. Show three or less in one second.

## Other colors

```blood draw
// A second team from the same art: each color near the first list becomes the one in the second list, and its shades stay.
let blue = [nullblood.r2d.Color.hex(0x3f7fd8), nullblood.r2d.Color.hex(0x274a9a)]
let green = p.c.recolor(blue, [nullblood.r2d.Color.hex(0x58b84a), nullblood.r2d.Color.hex(0x2c7448)])
// With an empty first list the colors go over the brightness, from dark to light: ice, gold, poison, night.
let ice = p.c.recolor([], [nullblood.r2d.Color.hex(0x0a1030), nullblood.r2d.Color.hex(0x1e5a9c), nullblood.r2d.Color.hex(0xf4ffff)])
let (team, frozen) = (p.c.guise(nullblood.r2d.Guise { recolor: green }), p.c.guise(nullblood.r2d.Guise { recolor: ice }))
```

Name each main color of the part in the first list, also its light and its shade. If other parts change too, use a smaller `near`, and if
a border keeps the old color, a larger one: `recolor(old, new, 0.3)`. The default is 0.2.

## Pixel art

Give `pixels` the size of one pixel of the art. Then the sprite has hard edges at each size of the screen, and the
outline, the fire and the wave stay on the grid of the art.

## A figure of many parts

Each sprite gets its own outline, so a figure of many sprites would have lines inside. Draw the figure two times: first with
`Guise { silhouette: 1.0, silhouette_color: GOLD, outline: 1.0, outline_color: GOLD }`, then as it is. Flash and silhouette need no second time.

## A look of your own

Write one function in WGSL. It gets one point of the sprite and gives its color.

```blood items
/// A band of light that goes over a card.
const SHEEN: str = r"
fn sprite(in: SpriteIn) -> vec4f {
    let far = (in.uv.x + in.uv.y * 0.5) / 1.5 - values[1].x;
    return vec4f(in.color.rgb + values[0].rgb * exp(-far * far * 90), in.color.a);
}
"
```

```blood open
let c = nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64))
let sheen = c.look(mut g, SHEEN, "sheen")                                      // in `open`: it compiles here. Keep it in the picture
```

```blood draw
let sheen = nullblood.r2d.SpriteLook {}                                   // the one from `open`
let values = [math.Vec4.new(2.0, 1.8, 1.2, 0.0), math.Vec4.new(0.5, 0.0, 0.0, 0.0), math.Vec4.ZERO, math.Vec4.ZERO]
let card = p.c.guise(nullblood.r2d.Guise { look: sheen, values })
```

| `in` has | It is |
| --- | --- |
| `color` | The picture with its `fill` and its new colors: linear light, and its alpha beside it |
| `uv` | The place in the picture, from 0 at the top left to 1 |
| `size`, `place` | The size of the sprite, and the place on the layer, in units |
| `time` | `Guise.time` |

- `values[0]` to `values[3]` are `Guise.values`: a value for each guise, and no new shader.
- `picture(uv)` reads another point of the picture. Outside it all is clear. `chance(p)`, `cloud(p)` and `clouds(p)` are noise from 0 to 1.
- Your look comes before the light, the silhouette, the flash, the fire and the outline, so all of them still work with it.
- Give other functions in your look a name that starts with the name of the look, for example `sheen_band`. The engine has short names of its own, such as
  `border`, `color` and `left`, and two functions with one name do not compile.
- An error names your look and the line of your text. `tools/shaders <game>` finds it with no browser open.

## Limits and cost

- Only sprites have guises. Shapes, text, tiles, plates and `crowd` do not. A sprite with a guise has no gradient, no gloss, no glow and no soft border.
- An outline wider than about a tenth of the sprite shows small steps at thin parts.
- Neighbors with the same look are one draw, also if each one has its own guise. A plain sprite between them starts a new draw. So draw many of
  one kind after each other.
- On an M3 Max in Chrome, 10,000 small sprites took 1.0 ms of GPU time plain, the same with a flash, about 1.7 ms while they burn
  and 1.5 to 2.1 ms with an outline. A phone is not measured. A guise for each of them took 0.5 ms more on the processor than one for all.
- It adds 5.5 KB to the download (gzip) of a game that uses it.
