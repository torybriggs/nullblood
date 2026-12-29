# Agent trial: the kite game

The trial: an agent that did not know the project made `games/kite` with the guide for agents of that day.

## Times

| Event | Clock (MST) | From the start |
| --- | --- | --- |
| First command | 22:30:08 | 0 min |
| First version passes `tools/check` | about 22:31:30 | about 1.5 min |
| First running build, with a capture and a score of 1 | 22:33:22 | 3 min 14 s |
| Finished game, committed | about 22:40:15 | about 10 min |

The first `tools/play` command took 1 min 56 s at 15% CPU. I did not find the cause.

## Failed builds

One.

| # | Error | Cause |
| --- | --- | --- |
| 1 | `type_mismatch: expected f32, found ()` at an `if` block | `Canvas.text` returns the width. It was the last expression of an `if` with no `else`. Fix: `let _ = c.text(...)`. |

## Result

- `tools/check` passes. `tools/test kite` passes (four stored runs).
- `games/kite/plays/first.play` (touch) and `keys.play` (Space) reach a score of 1.
- `fall.play` reaches the end of a run. `again.play` starts again with one tap.
- Captures: `.build/kite-cover.png` and `.build/kite-desktop.png`. No console or GPU errors.
- I improved the picture three times: scenery and lantern light; hill shape, pops and flashes; the desktop panel.
- There is no sound. The document does not tell how to add it.

Not verified: a real phone, a mouse click, smoothness at 120 Hz, frame time, a person's opinion of the
controls, and a score above 1. I did not prove that each seed gives lanterns that the kite can reach.

## Engine source that I opened

No other game was necessary. I searched `games/*/view.blood` once for `fn hear`, for this report.

| File | What I looked for | The line that prevents it |
| --- | --- | --- |
| `engine/r2d/canvas.blood` | Shapes, `Style`, gradients, glow, layers, polygon format | Gap 1 |
| `engine/r2d/font.blood` | How to draw text | Gap 2 |
| `engine/r2d/camera.blood` | How to make the view larger on a tall phone | Gap 3 |
| `engine/post/present.blood` | Names of the bloom and vignette settings | Gap 1 |
| `engine/core/app.blood` | The meaning of `alpha`, and the sound method | Gaps 4 and 5 |
| `engine/core/input.blood` | The list of input fields. It was not necessary. | None |
| `engine/audio/*.blood` | The sound call, after the game was complete | Gap 4 |

## Gaps in the guide for agents of that day

The sound call in gap 4 compiles. I did not hear it. The other code lines come from the game or the source.

### 1. Drawing (the largest gap)

The document shows only `circle` and `rect`. A good picture is not possible with these two. Add:

> ## Draw
>
> Shapes: `circle(x, y, r, s)`, `ellipse(x, y, rx, ry, s)`, `rect(x, y, w, h, s)`,
> `round_rect(x, y, w, h, radius, s)`, `ring(x, y, r, width, s)`, `line(x0, y0, x1, y1, width, s)`,
> `taper(x0, y0, x1, y1, width0, width1, s)`, `polygon(points, s)` and `path(points, width, s)`.
> `points` is a slice of `x, y` pairs, 64 points or less. Rect and ellipse positions are centers.
> `p.c.push(x, y, turn, scale_x, scale_y)` moves the next shapes until `p.c.pop()`.
> `p.c.on(n)` selects world layer 0 (back) to 11.
>
> `ichor.r2d.Style` has `fill`, `to`, `gradient` (`.Vertical` from `fill` at the top, `.Horizontal`,
> `.Radial`), `edge`, `outline`, `soft`, `glow`, `blend` (`.Alpha` or `.Add`) and `turn`.
> Colors: `ichor.r2d.Color.hex(0xff8a30).alpha(0.5).times(1.8)`. A value above 1 blooms.
> A soft light: a circle with `gradient: .Radial`, `to` with alpha 0 and `blend: .Add`.
> Picture settings: `c.post.bloom = 0.22` and `c.post.vignette = 0.3` after `Canvas.open`.

### 2. Text and HUD

> Call `p.c.hud()` after the world shapes. The HUD has y down, starts at the top left and uses CSS px.
> `p.c.hud_size()` gives `(width, height)`. `p.c.safe` is top, right, bottom, left.
> `p.c.number(score.to_i64(), x, y, t)` and `let _ = p.c.text("Hi", x, y, t)` draw text. Both return
> the width. `t` is `ichor.r2d.Type { size: 22.0, align: .Center, look: style }`.
> The size does not change with the screen. Scale it for desktop.

### 3. The camera on a tall screen

The default of 640 × 360 makes all things very small on the small screen. Add:

> To change the visible rectangle, use `ichor.r2d.Camera { see_w: 340.0, see_h: 420.0 }`.
> `p.c.view_half()` after `begin` gives the visible half width and half height. Use it to fill the
> screen. Keep game rules independent of this size.

### 4. Sound

> ## Sound
>
> Add `hear` to the `View`. It runs after each tick.
> `fn hear(mut p: Picture, w: World, mut audio: ichor.audio.Audio) { if w.lit_t == w.t && w.score > 0 { audio.play(ichor.audio.pickup(w.score)) } }`
> Other sounds: `jump()`, `confirm()`, `lose()`, `whoosh(speed)`, `wind()`. See `engine/audio/library.blood`.

### 5. `alpha`, random numbers, restart

> `alpha` in `draw` is the part of the next tick that has passed (0 to 1). Add `velocity * alpha *
> ichor.DT` to positions for smooth motion at 120 Hz.
>
> `open(seed)` is the only source of chance. Keep the seed in `World`, or keep a generator there.
> To start again, set `w = World { seed: w.seed + 1 }` in `tick`. Ignore taps for 30 ticks after the
> end, so that a held finger does not skip the result.

### Small gaps

- Say that `tools/play` prints the full report on one long line. A short summary line would help.
- Say that `tools/test <game>` also prints all engine tests. Read the `kite/` lines.

## Score: 8 of 10

The loop is very good. The template built at once, the check is fast, and scripts give the same result
each time. State, captures, sheets and tests worked with no repair. The one compile error was clear.
The score is not higher because the document stops at two shapes. For the picture, text and sound, an
agent must read the engine source. With gaps 1 to 4 closed, my score is 9.

## Second pass, after the trial

This pass is not part of the 10 minutes. It put Kite in the gallery.

- It added sound, the shared title, hint and end card, a best score, and a wind that gets faster slowly.
- A pilot that changes its finger each 8 ticks lights 30 lanterns with seeds 0 to 7.
- `games/kite/plays/long.play` lights 14 lanterns with seed 1 and misses none.
- `tools/listen --game kite` on that run gives -27.1 LUFS, a peak of -7.6 dB and no stolen layers. No person heard it.
