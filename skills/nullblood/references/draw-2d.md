# Draw in 2D

Contents: the camera and layers, a clip for the HUD, shapes and style, lamps and shadows, title, hint and end card, long text and languages, large forms, images and crowds, rules for a clear picture.

`nullblood.r2d.Canvas` draws shapes, sprites, tiles, text and lamps. All calls and limits: `engine/r2d/README.md`. Each shape on one
page: `games/lab2d/chart.blood`. A full scene with lamps: `games/lamplighter/hall.blood`.

## The camera and the layers

```blood draw
p.c.begin(g, nullblood.r2d.Camera { x: w.x, y: 0.0, see_w: 340.0, see_h: 420.0 })
let (hw, hh) = p.c.view_half()                                    // the half size of what is visible now
p.c.rect(w.x, 0.0, hw * 2.0, hh * 2.0, nullblood.r2d.Style { fill: nullblood.r2d.INK, solid: true })
p.c.on(3)                                                         // world layer 0 (back) to 11
p.c.push(w.x, 20.0, 0.3, 1.0, 1.0)                                // place, turn, stretch for the next shapes
p.c.round_rect(0.0, 0.0, 80.0, 40.0, 8.0, nullblood.r2d.Style { fill: nullblood.r2d.GOLD, soft: 1.0 })
p.c.pop()
p.c.hud()                                                         // from here: CSS px, origin top left, y down
let (width, height) = p.c.hud_size()
let t = nullblood.r2d.Type { size: 22.0 * p.c.unit(), align: .Center, look: nullblood.r2d.Style.of(nullblood.r2d.GOLD) }
let _ = p.c.text("LAMPS", width * 0.5, height - p.c.safe[2] - 30.0, t)
p.c.end(mut g)
```

- The world has y up. A position is the center of a shape. Angles are radians.
- `see_w` and `see_h` give a rectangle that is always visible. A wide screen shows more at the sides. So no rule can depend on the edge
  of the screen.
- `safe` has the top, right, bottom and left insets of the phone.
- A tap in the world: `camera.world_at(input.width, input.height, point.px, point.py)`. Put the camera values in `World`, because the
  tick needs them. Do this only when there is a point: before the first contact the width is 0, and then the result is not a number.
- `p.c.unit()` makes text larger on a large screen. `nullblood.r2d.SMALL_TEXT * p.c.unit()` is the smallest text.
- A text call gives its width. Write `let _ =` when you do not need it.

## A clip: a list that moves, or a part of a sprite

`clip` cuts the next shapes of the HUD to a rectangle, until `unclip`.

```blood draw
p.c.hud()
let list = nullblood.r2d.Area { x: 20.0, y: 80.0, w: 200.0, h: 120.0 } // the left, the top, the width and the height, in points
let (step, moved): (f32, f32) = (44.0, 30.0)                               // `moved`: how far a finger moved the list, from `World`
p.c.clip(list)
for i in 0..40u32 {
    let y = list.y - moved + (i.to_f32() + 0.5) * step
    if y < list.y - step || y > list.y + list.h + step { continue } // a row that nobody sees costs nothing
    let _ = p.c.text("ROW ${i + 1}", list.x + 12.0, y, nullblood.r2d.Type { size: 18.0 })
}
p.c.unclip()
let full: f32 = 0.4                                               // a moon that is 40% full, from the bottom
p.c.clip(nullblood.r2d.Area { x: 240.0, y: 80.0 + 60.0 * (1.0 - full), w: 60.0, h: 60.0 * full })
p.c.circle(270.0, 110.0, 30.0, nullblood.r2d.Style.of(nullblood.r2d.GOLD)) // a `sprite` goes the same way
p.c.unclip()
```

- The edges are hard: they lie on whole pixels of the screen. For a soft edge draw a band with a gradient over the end of the list.
- It is a rectangle of the screen. `push` does not move or turn it. A new `clip` takes the place of the old one, and `hud()` ends it.
- It is for the HUD only: a call before `hud()` stops the game. In the world, a higher layer covers what must not show.
- A part outside the screen and a size of 0 are correct: what is outside does not show.
- It changes the picture, not the rules. A row that is cut off still gets a tap, so the rule must also ask if the finger is in the list.
- Each clip costs one more draw for each layer that has shapes in it, and one for the shapes after it. A picture without a clip costs the same as before.
  So use one clip for a full list, not one for each row.

## Shapes and style

`circle(x, y, r, s)`, `ellipse(x, y, rx, ry, s)`, `rect(x, y, w, h, s)`, `round_rect(x, y, w, h, radius, s)`, `ring(x, y, r, width, s)`,
`line(x0, y0, x1, y1, width, s)`, `taper(x0, y0, x1, y1, width0, width1, s)`, `polygon(points, s)`, `path(points, width, s)`,
`ridge(x0, x1, base, heights, s)` for hills and waves. Points are flat x, y pairs in a `[f32]`, 64 pairs at most.

`Style` has `fill`, `to` and `gradient` (`.Vertical`, `.Horizontal`, `.Radial`), `edge` (the color of the line around it) and
`outline` (its width), `soft` (width of the border), `glow`,
`blend` (`.Alpha` for paint, `.Add` for light), `bevel` and `lit` for relief under lamps. A color above 1 blooms: `GOLD.times(2.0)`.
`solid: true` on a floor, a wall or a sky saves time on a phone.
For a soft halo use `soft`, not a gradient to alpha 0: `c.circle(x, y, r * 0.5, Style { fill: color.alpha(0.3), soft: r, blend: .Add })`.
On an `ellipse`, `outline`, `soft` and `glow` count in parts of its two radii, not in units: 0.1 is a tenth. So the line is thicker at the long side, and a `glow` of 9
fills the screen. For a line with one width draw a larger ellipse behind it. For the glow draw a soft circle. `push` with a stretch does the same to each shape.

## Lamps and shadows

A scene in the dark: a low `ambient`, shapes with `lit: true`, lamps, and what stops their light.

```blood draw
p.c.ambient = nullblood.r2d.Color.hex(0x10131f)                       // the light with no lamp. WHITE, the start value, hides each lamp
p.c.seep = 2.0                                                    // the light goes 2 units into a wall, so its border is visible
p.c.air = 0.05                                                    // the beam is a little visible in the air
p.c.begin(g, nullblood.r2d.Camera { see_w: 340.0, see_h: 420.0 })
p.c.rect(0.0, 0.0, 700.0, 700.0, nullblood.r2d.Style { fill: nullblood.r2d.Color.hex(0x6a7080), lit: true })
p.c.light(nullblood.r2d.Light { x: -60.0, y: 40.0, radius: 220.0, size: 5.0, color: nullblood.r2d.GOLD.times(2.0) })
p.c.block_rect(40.0, 0.0, 30.0, 120.0)                            // the center and the size of a wall
p.c.block_line(-90.0, -80.0, 10.0, -100.0, 3.0)                   // for a cave: one line for each edge of the rock
p.c.end(mut g)
```

- `lit` is `false` at the start: a shape without it ignores the lamps and stays bright. Use that for eyes, sparks and signs.
- `radius` is where the light ends. A larger `size` gives softer shadows. 64 lamps count in one picture.
- A blocker draws nothing. Draw the wall too. Give only the blockers near the view.
- `Canvas.open(mut g, atlas, true)` is for a 3D game with a HUD: it has no lamps. `Canvas.open(mut g, atlas, false, false)` is for a small picture without text: it starts sooner.

## Title, hint and end card

```blood draw
p.c.begin(g, nullblood.r2d.Camera {})
p.c.hud()
let seconds = w.t.to_f32() * nullblood.DT
if w.score == 0 {
    p.c.wordmark("LAMPS", 1.0)                                    // 0 to 1: fade. One more number is the ink behind: 0.0 gives only a letter shadow
    p.c.hint("HOLD TO WALK", seconds, 1.0)
} else {
    let card = nullblood.r2d.Result { name: "ALL LAMPS LIT", medal: .Silver, value: nullblood.r2d.points(w.score), best: nullblood.r2d.points(w.best), record: w.record }
    p.c.result(card, w.ended.to_f32() * nullblood.DT)                 // seconds since the end. `record: true` says NEW BEST
}
p.c.end(mut g)
```

Use these, so that all games look like one family. The hint fades in from 0 s, so a still of the title has no words: they say that the game can start. The card has "TAP TO PLAY AGAIN", and its field `note` is one more small line, for example `note: "20 OF 26 LAMPS"`. `p.c.card_area()` gives its rectangle: move the
camera so that the hero is not behind it. `p.c.ink_band(x, y, w, h)` makes words clear on a busy picture.

## Long text and languages

```blood items
/// All texts of the game. A text that is missing in one language is an error of the compiler.
struct Texts { goal: str, hold: str }

fn Texts.of(lang: nullblood.r2d.Lang) -> Texts {
    match lang {
        .French => Texts { goal: "Allume chaque lampe avant l’aube.", hold: "MAINTIENS POUR MARCHER" }
        .German => Texts { goal: "Entzünde jede Lampe, bevor es hell wird.", hold: "HALTEN ZUM GEHEN" }
        _ => Texts { goal: "Light each lamp before the dawn.", hold: "HOLD TO WALK" }
    }
}
```

```blood draw
let texts = Texts.of(.French)                                     // make it one time, in `open` and when the language changes
p.c.speak(.French)                                                // the words of the engine: "TOUCHEZ POUR REJOUER"
p.c.begin(g, nullblood.r2d.Camera {})
p.c.hud()
let (width, height) = p.c.hud_size()
let t = nullblood.r2d.Type { size: 18.0 * p.c.unit(), align: .Center, look: nullblood.r2d.Style.of(nullblood.r2d.MARBLE) }
let room = width * 0.8
let size = p.c.text_box(texts.goal, width * 0.5, height * 0.3, room, t, 3)      // y is the top. 3 lines at most, then "…"
let _ = p.c.text_fit(texts.hold, width * 0.5, height * 0.3 + size.h + 40.0, room, t) // one line that gets smaller to fit
assert p.c.text_size(texts.goal, room, t, 3) == size              // the measure alone, for a panel behind the text
p.c.end(mut g)
```

- Letters: the languages of western and central Europe come from code. All others come from the device: see below.
- A line breaks at a space, after a hyphen and at `\n`. Write the space before `!` and `?` in French as `\u{a0}`: it does not break.
- `leading` in `Type` is the height of a line: 1.35 em. In a box, the capitals are in the middle of the line.
- **The rules never read the width of a text.** Give a button a fixed rectangle, and let the text fit in it. German and French are up to 40 % longer than English.
- Keep the language out of `World`, except when the player selects it there: a run must not depend on it.
- Example: `games/labtext`.

### Greek, Cyrillic, Arabic, Hindi, Chinese, Japanese, Korean, and your own font

There is nothing to switch on. The browser draws each letter that the engine does not have, one time. After that, the letter is as the
others: each size, weight, outline and glow.

```blood draw
p.c.speak(.Japanese)                                              // in `open`, and when the language changes: it also selects the form of a letter
p.c.begin(g, nullblood.r2d.Camera {})
p.c.hud()
let t = nullblood.r2d.Type { size: 20.0 * p.c.unit(), align: .Center }
let _ = p.c.text_box("夜は長く、道は寒かった。", 180.0, 60.0, 300.0, t)
let _ = p.c.text("سلام", 180.0, 120.0, t)
p.c.end(mut g)
```

A font file of the game (`.woff2`, `.ttf`, `.otf`) goes in `assets/`. Load it in `View.open`, and keep the `Face` in the view:

```blood open
let c = nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64))
let title = nullblood.r2d.Type { size: 44.0, face: c.face("cormorant.woff2") }
```

- A new letter is visible after two or more pictures. Until then its place is empty. Its width is an estimate: exact for Chinese, Japanese and
  Korean, but a line in another script can move a little. So show a long text with a short fade.
- The browser works between the pictures, 3 ms at a time: 2 ms for a Japanese letter, 4 ms for an Arabic word (MacBook M3 Max).
  A page of a new language then costs your pictures 1 to 5 ms in total, one time. Later, a page costs 0.04 to 0.08 ms of the processor;
  English costs 0.05 ms.
- The sheet has room for about 400 different Chinese letters. When it is full, it starts again and the letters come back. One picture
  cannot show more than that: letters are then missing.
- A line of Chinese or Japanese breaks between two letters, but not before `。`. Korean and Hindi break at spaces.
- Arabic and Hebrew go from right to left. `align` does not change: give `.Right` for a text on the right side.
- With `track`, Arabic and Hindi get space between words, not between letters.
- The letters of the device are different on each device. Use a font file when the look must be the same. Keep it small: only the letters
  that you use (`python -m fontTools.subset font.ttf --unicodes=20-7e --flavor=woff2`), and write its license in `assets/LICENSE.md`.
- `weight: 0.1` shows a font as it is. More is thicker, less is thinner.
- For Vietnamese, use a font file: the engine has only a part of its letters, and two fonts in one word look bad.
- Not there: colors of emoji (they have one color) and line breaks in Thai words.
- Examples: `games/labtext` (24 languages), `games/labrain` (a font file).

## Rock, ground and other large forms

A `polygon` costs corners × area in each frame. For a large form that does not change, make a mesh of triangles one time, in `open`:

```blood items
fn hill(mut c: nullblood.r2d.Canvas, mut g: nullblood.gfx.Gpu, line: [f32]) -> nullblood.r2d.Mesh {
    let s = nullblood.r2d.Shape.new()
    s.fill(line, 12.0) { _, y => nullblood.r2d.Color.hex(0x4a5578).times(std.f32.max(1.0 + y * 0.01, 0.1)) }  // dark in the deep
    nullblood.r2d.Mesh { rough: 0.4, grain: 20.0, ..c.bake(mut g, s) }
}
```

- In `draw`: `p.c.mesh(p.hill, nullblood.r2d.Style { lit: true })`. It keeps its place in the order of the calls. `push` moves it. World layers only.
- `fill(points, size) { x, y => color }` takes an outline with any number of corners and no hole. No side of a triangle is longer than
  `size`. A smaller `size` gives a finer color and costs almost nothing.
- For facets and cracks, set the triangles yourself: `s.vertex(x, y, color)` gives a number, and `s.triangle(a, b, c)` takes three.
- For a form on a form (a slab on a wall, a crack in a slab), call `s.over()` before it. Then its border is soft, and no border below shows through.
- `rough` (0 to 1) is a noise in the brightness, with spots of size `grain`. With `lit`, lamps find small hills in it. It costs time for
  each pixel, so use 0 for a form that is far away or in the dark.
- `skin` puts a picture of the atlas on it, again and again: `nullblood.r2d.Mesh { skin: .Some(rock), skin_size: 7.0, ..c.bake(mut g, s) }`.
  One copy is `skin_size` units wide. It multiplies the colors: a linear gray of 0.5 (0xbc in the file) changes nothing. So use a picture
  that repeats, with little contrast. `skin_power` from 0 to 1 makes it weak. Example: `Stage.grow` in `games/heartstitch/art/stage.blood`.
- The border has a soft edge of one pixel. A mesh outside the view does not go to the GPU.
- After a change of the level: `old.free(mut g)`, then `bake` again. Example: `rock` in `games/labtiles/view.blood`.

## A painting behind the game

A plate is one large picture with its own texture: it takes no room in the atlas.

```blood open
let c = nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64))
let far = c.load_plate(mut g, "cave.webp", 1280, 720)              // one time, the size in texels
// In each `draw`, before the ground:
c.parallax[0] = 0.14
c.on(0)
c.plate(far, 0.0, 0.0, 32.0, 18.0, nullblood.r2d.Style {}, past: 24.0) // the middle, the size, and how far its border goes on
```

- `fill` of the style multiplies its colors. A layer has its place in the order of the calls.
- With a parallax of `k`, the picture needs the size view + (room - view) · `k`. Else a border shows. `past` hides it on a tall screen.
- Keep it light and with low contrast where the hero is. Draw a dark gradient over its high part, so that beams of light show.
- One of 1280 x 720 is 30 KB as WebP and 3.7 MB of GPU memory. `far.free(mut g)` gives it back. To load one
  during play, add `true` after the size: the game does not wait for the file, and the plate shows when it is there. Example: `games/heartstitch/art/vista.blood`.

## A picture in the HUD

A portrait, a map or a card is a plate too. It works in a 2D game and over a 3D scene.

```blood open
let c = nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64), true)   // true: over a 3D scene
let face = c.load_plate(mut g, "face.webp", 192, 192)
// In each `draw`:
c.hud()
c.plate(face, 80.0, 80.0, 96.0, 96.0, nullblood.r2d.Style {}, round: 16.0)      // the middle, the size and the corners, in points
```

- `round` is the radius of the corners. The border is smooth. `push`, `clip` and `fade_hud` work as with a shape, and so does the order of the calls.
- `fill` multiplies the colors, and its alpha fades the picture: `nullblood.r2d.Style.of(nullblood.r2d.WHITE.alpha(0.5))`.
- Make the file about as large as it is on the screen: 96 points are 192 pixels, because the canvas has at most 2 pixels for each point. A plate has no smaller copies of itself, so a file more than two times too large flickers when it moves.
- Memory is 4 bytes for each pixel of the file: 0.15 MB for this one. For very many small pictures, use the atlas (`assets.md`).
- A picture with a transparent part keeps the color of its edge there too. If that part is black, the edge gets a dark line. Many tools make it black: `cwebp -exact` does not.
- To load a picture when a menu opens, add `true` after the size. The plate is clear until the file is there. `g.result(face.came)` gives one word when it comes, and your fade can start then.
- `c.plate_of(mut g, view)` makes a plate from a texture that your own passes draw. Multiply the alpha into its colors, and use a format that
  a sampler can filter. After you make the texture again, make the plate again too. The picture of an `Eye` of `r3d` does not go here: it is light, with no tone curve.

## A part of the HUD that fades as one

If you give each shape of a card a lower alpha, the shapes behind show through the ones in front. A group fades like one flat picture.

```blood draw
let show = std.f32.min(w.t.to_f32() * nullblood.DT, 1.0)
p.c.hud()
p.c.group(mut g, show)                                                  // 0 is clear, 1 is whole
p.c.round_rect(180.0, 120.0, 240.0, 120.0, 16.0, nullblood.r2d.Style.of(nullblood.r2d.INK))
let _ = p.c.text("A CARD", 90.0, 130.0, nullblood.r2d.Type { size: 28.0 })
p.c.ungroup()
```

- Call it in each frame, also at 0 and at 1. Then its pipeline compiles before the first fade.
- At 1 the shapes draw on the canvas, and at 0 nothing draws. Neither has a layer.
- Between 0 and 1 the group has a layer as large as the canvas: 4 bytes for each pixel, 8.3 MB at 1920 x 1080. The engine frees it 300 frames after
  the last fade. Two groups that fade at the same time have two layers, so put one group around the whole menu.
- A plate, a text and a `clip` work in a group. It lies on the layer of the HUD where it begins. A group in a group is not possible.
- The layer took 0.01 to 0.03 ms of GPU time at 1902 x 1074 on an M3 Max, in WebKit, with two runs. A phone is calculated, not measured: 0.02 to 0.14 ms.
- `fade_hud` weakens the group as one shape. So the pause menu can fade the HUD while your card is open. Call `ungroup` before `g.pause.draw`.
- Shapes that add light (`blend: .Add`) can look a little darker or brighter at 1 than just below it, because the layer cannot hold more than white.

## Images and crowds

- A character, a prop or a scene with light and shade from code: `draw-sprites.md`.
- `atlas.paint(w, h) { x, y => color }` in `open` makes a sprite from code. x and y go from -1 to 1. `c.sprite(image, x, y, w, h, style)` draws it.
- A sprite from a file, and a sheet that plays: `assets.md`, "Sprites and sheets in 2D".
- A hit flash, an outline, a sprite that burns away, team colors or your own WGSL on a sprite: `sprite-guises.md`.
- For hundreds of sprites use `c.crowd(...)`, and for a grid `c.tiles(map, style)`. For light from each pixel use `Radiance`
  (`games/smelt/picture.blood`). For a million particles use `nullblood.fx` (`engine/fx/README.md`).
- Coins, flames, dust, sparks, smoke, rain and confetti are ready, one call each: `effects.md`, "In a 2D game".
- A canvas that you do not need any more, for example that of the last region, keeps its GPU memory until you call `c.close(mut g)`. It takes the
  canvas, so nobody can draw with it after that. Free your own plates and meshes with `free`.
- A picture of your own pixels (a pixel buffer, a simulation) is a texture that you write with `g.write_texture`, with your own pipeline:
  `games/smelt/picture.blood`.

## Rules for a clear picture

- Three levels of light: a dark back, a middle play field, a light hero. Test: a small, gray copy of the capture still shows the hero.
- The hero has 5 % of the width or more on `phone`. The finger must not cover it: keep it in the upper 60 % of the screen.
- Small marks need 8 CSS px or more. Text has full alpha and stays off busy parts.
- One thing glows at a time. If all things bloom, nothing is important.
- Move the camera in `tick`. A camera that moves in `draw` changes the picture at other display rates.
- For motion between ticks, add `velocity * alpha * nullblood.DT` to the position in `draw`.
