# 2D renderer

A `Canvas` draws shapes, sprites, text, tiles, 2D lights with soft shadows, and a HUD. The world has y up. The HUD has y down and counts CSS points. Examples: `games/lab2d/chart.blood` (each shape) and `games/lamplighter/hall.blood` (a full scene).

```blood
let atlas = nullblood.r2d.Atlas.new(512)                                  // in View.open
let coin = atlas.paint(64, 64) { x, y => color_at(x, y) }             // -1 to 1, y up
let hero = atlas.sheet("hero.png", 8, 2, 48, 48)                        // a file: c.sprite(hero.play(seconds), ..)
let c = nullblood.r2d.Canvas.open(mut gpu, atlas)                         // View.resize: c.resize(mut gpu)

c.parallax[1] = 0.3                                                   // layer 1 is far away
c.begin(gpu, nullblood.r2d.Camera { x, y, see_w: 330.0, see_h: 300.0 })   // this box is always in view
c.on(4)                                                               // world layer 0 to 11
c.tiles(map, nullblood.r2d.Style { lit: true, bevel: 1.6 })               // only the visible cells
c.round_rect(x, y, w, h, r, nullblood.r2d.Style { fill: STONE, lit: true, bevel: 4.0, gloss: 0.2 })
c.circle(x, y, r, nullblood.r2d.Style.neon(GOLD.times(2.0), 20.0))        // more than 1 blooms
c.push(x, y, turn, squash, stretch); c.polygon([..], style); c.pop()  // also ellipse ring arc line taper ngon star path
c.sprite(coin, x, y, w, h, nullblood.r2d.Style { flash: 0.5, edge: WHITE })
c.sprite(hero, x, y, w, h, nullblood.r2d.Style { guise: hurt })           // hurt = c.guise(Guise { flash: 1.0, outline: 1.0 }): flash, outline, fire, colors, own WGSL: `guise.blood`
c.crowd(mut gpu, w.bullets, [nullblood.r2d.Look { image: coin, ink: GOLD.ink() }], .Add)   // very many sprites
c.plate(far, x, y, w, h, nullblood.r2d.Style {}, past: 24.0)              // a painting from c.load_plate, behind the game. In the HUD: a card, `round: 16.0`
c.light(nullblood.r2d.Light { x, y, radius: 250.0, size: 4.0, height: 32.0, color: GOLD.times(2.0) })
c.block_rect(x, y, w, h)                                              // it stops light. Also block_circle, block_line
c.seep = 1.0                                                          // light fades that far into a blocker. 0: it ends at its border
c.ambient = NIGHT; c.air = 0.05                                       // base light, and light in the air
c.post = nullblood.post.Settings { agx: false, bloom: 0.2, vignette: 0.5 }
c.hud()                                                               // the next shapes are the HUD; c.safe has the insets
c.clip(nullblood.r2d.Area { x, y, w, h })                                 // the next shapes of the HUD only show in it, until c.unclip()
c.group(mut gpu, show); card(mut c); c.ungroup()                      // a part of the HUD that fades as one picture
let width = c.text("NULLBLOOD", x, y, nullblood.r2d.Type { size: 40.0, weight: 0.06, track: 0.2, align: .Center })
c.number(score, x, y, nullblood.r2d.Type {})                              // no allocation
c.text_fit("NOUVEAU RECORD", x, y, room, t)                           // one line that gets smaller to fit
let size = c.text_box(poem, x, top, room, t, 4)                       // wrapped lines, 4 at most. c.text_size only measures
c.own(own, group, corners, [a, b, 0])                                 // your pipeline at this place, in the same layer, push, clip and group: `own.blood`
c.cover(nullblood.r2d.Cover { shape: .Iris, amount: t, color: INK, edge: GOLD, x, y })     // the transition
c.end(mut gpu)
```

## Words of the game family

`family.blood` gives each game the same title, hint and end card. Call it in the HUD. Do not write your own.

```blood
c.wordmark("KNELL", show)                                             // the title; show is 0 to 1
c.hint("TAP TO STRIKE", time, show)                                   // one hint, in capitals, at the bottom
let r = nullblood.r2d.Result { name: "THE TEMPLE WAKES", medal: .Gold, value: nullblood.r2d.seconds(w.time), best: nullblood.r2d.seconds(w.best), note: "58% GILDED" }  // one time, at the end
c.result(r, seconds_since_the_card)                                   // it fades in, and it has "TAP TO PLAY AGAIN"
let a = c.card_area()                                                 // move the camera, so that the hero is not in it
c.ink_band(x, y, w, h)                                                // behind other words on a busy picture
nullblood.r2d.SMALL_TEXT * c.unit()                                       // the smallest text
```

## Languages

- The font has the letters of western and central Europe. English letters are on the sheet from the start. A different letter goes on it
  when a text first shows it, and a mark such as `é` is made from its base and its accent (`letters.blood`).
- All other scripts, and all letters of a font file (`Canvas.face`), come from the host one time: `script.blood` asks with command 30, and
  `host/letters.js` draws the letter and makes the distance to its edge. The page loads that file when the first such letter comes.
- `Lang` names 24 languages. `c.speak(lang)` sets the words that the engine shows itself, for example on the end card.
- Only `Canvas` can measure a text, so the rules cannot: a width changes with the language. Rules use fixed rectangles, and the text fits in them.

## Light from each pixel

`Radiance` is for a picture where each pixel can give or stop light, for example falling gold in a cave. It uses radiance cascades. The cost does not change with the number of lights. `games/smelt/picture.blood` is the example.

```blood
let r = nullblood.r2d.Radiance.open(mut gpu, nullblood.r2d.Radiance.fit(w), nullblood.r2d.Radiance.fit(h))   // one texel for each cell
// Draw the field in the pass r.into: rgb is the light that a texel gives, alpha is how much light it stops.
r.run(mut gpu)                                                        // then read r.light, r.toward and r.field
```

- Let the field cover the view and a margin. Move it in steps of 64 texels, so that the light does not flicker.
- For light that comes back from walls, add `r.light` of the last frame × the color × alpha to the field.
- `Canvas.light` is better for a scene of shapes with some lamps.

## Rules

- Move the camera in `Sim.tick`, not in `draw`. `draw` runs at the display rate.
- `soft` is the width of the border. A large value gives fog, a shadow or a shape out of focus.
- `lit` takes the lamps, `ambient` and `sun`. `bevel` gives the relief: a circle with `bevel` = radius is a ball. For a sprite, the brightness of the image is the height.
- Limits: 64 lights, 256 light blockers, 64 points in a polygon or path.
- One polygon costs its points × its area on the GPU. For hills and waves use `c.ridge(x0, x1, base, heights, style)`: any number of points has the same low cost.
- Large plain `rect`s and all `tiles` take a short shader by themselves. A radius, a glow, `soft`, `outline` or `gloss` needs the long one.
- Set `solid: true` on a wall, a floor or a sky with no clear part. A phone GPU then does not draw what it hides. Its border is hard, and it ignores the alpha of an image.
- `crowd` needs `impl nullblood.r2d.Crowd` for the data. Its sprites take no light, and it is for world layers only.
- A warm frame makes no heap allocation (`r2d_tests.blood`).

## Measure

`tools/gpu bench/r2d/run.mjs lab2d --keys KeyB@5-7 --size 1280x720` prints one JSON line. `bench/r2d/table.py` makes a table from the lines.

## Measured

Phone: a modern iPhone, medium, 1902×1074, Lamplighter. Before and after the short shaders and `solid`. Two runs after.

| Measure | Before | After |
| --- | --- | --- |
| GPU "2D shapes" p50 | 6.28 ms | 4.18 and 4.43 ms |
| GPU "2D shapes" p99 | 10.25 ms | 6.12 and 5.97 ms |
| All GPU passes p50 | 7.01 ms | 6.41 and 6.43 ms |
| All GPU passes p99 | 11.16 ms | 7.12 and 7.04 ms |
| Font load | 129 ms | 91 ms |

- The phone frame p99 was 16.9 ms.
- Short shaders on and off give almost the same picture: Lamplighter 54 to 60 dB PSNR (4 frames), Knell 67 to 69 dB (an older build).
- Heap: no growth after the first frame in 1,800 frames of `lab2d`, Lamplighter and Knell (Node, no GPU).

Not verified: the phone after the last review repairs. No person has listened to the Lamplighter sound. Text still uses the long shader.
