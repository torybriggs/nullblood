# Tincture, screen effects

Contents: the effects, code for a scene, code for a canvas, an effect of your own, what a phone gets, limits, the check.

A screen effect changes the finished picture: a shock wave, hot air, an old tube, a flash. All of them run inside the last pass, so they need no
new pass and no new image. A game chooses its effects when it opens, and its download and its shader have only these. Then it gives their values in
each frame, with one call. A game without them pays nothing in its shaders, and about 0.2 KB in its program. The shock wave alone adds about 8 KB to the download (gzip). `games/labtincture` shows each one:
`tools/play labtincture --tune effect=1`, from 1 to 12.

| Choose, from `nullblood.post` | Field of `nullblood.post.Effects`, 0 is off | Other fields |
| --- | --- | --- |
| `SHOCK` | `s.shock(at, size, age)` in each frame, up to 8 with `HEAT` | `power`, `life` |
| `HEAT` | `s.heat(at, wide, high)` in each frame | `power` |
| `WATER` | `water`, 0 to 1 | `water_color` |
| `BLUR` | `blur`, 0.1 to 0.3: streaks away from a point | `blur_x`, `blur_y` |
| `PIXELS` | `pixels`: the size of a pixel, in points | with `colors` it is pixel art |
| `COLORS` | `colors`: steps from dark to light, 3 to 8. With a palette: 1 | `pattern`, 0 to 1; `set_palette` |
| `HALFTONE` | `halftone`: the size of a dot in points, 4 to 8 | |
| `CRT` | `crt`, 0 to 1 | `crt_lines` |
| `GLITCH` | `glitch`, 0 to 1 | |
| `DAMAGE` | `damage`, 0 to 1, at the edge | `damage_color` |
| `FLASH` | `flash`, 1 and back to 0 in about 0.15 s | `flash_color`, `flash_x`, `flash_y` |

## In a scene

```blood open
s.post.choose(mut g, [nullblood.post.SHOCK, nullblood.post.FLASH, nullblood.post.CRT])   // one time, in `open`. The order of the list does not matter
```

```blood draw
let since = w.t.to_f32() * nullblood.DT - 2.0                                              // seconds since the blow
let blow = math.Vec3.new(0.0, 1.0, 0.0)
let e = nullblood.post.Effects { crt: 1.0, flash: if since < 0.0 { 0.0 } else { std.f32.exp(-14.0 * since) } }
if p.s.seen(blow) is .Some((x, y)) { e.flash_x = x; e.flash_y = y }
p.s.shock(blow, 5.0, since)                                           // 5 meters. Before 0 and after `life` it does nothing
p.s.screen_effects(mut g, e)                                         // the last one, before `p.s.draw`
```

- A frame without `screen_effects` shows no effect, also no shock wave. Then it costs what it costs without effects.
- Set the camera of the frame before `shock`, `heat` and `seen`: they find the place in the picture.
- An effect that the game did not choose stops the game, and the message names it.
- The order is fixed. Shock, heat and water bend the picture. Then come blur, pixels, the glow, your own effect, the colors, damage and flash, few
  colors or halftone, and last glitch and the tube. Smoke and fire bend too. The HUD does not.
- **Three flashes in one second, and no more.** More can start a seizure. The engine counts each rise and each new color of `flash` and `damage`, in the time of the person,
  and the next one does not show. So a fast weapon needs another sign for each hit: sparks, a sound, a guise.
  The limit counts these two only, and not an effect of your own: there, keep to the rule yourself.
  Each scene and each canvas has its own count. A new one starts from zero, and two with effects at the same time count apart. So do not flash from both, and do
  not flash again directly after you open a new one.
- `glitch` has six new patterns in a second, but one place of the picture gets three at most. So it is no flash by itself, also in a bright scene or one with hard stripes.
- The shader of the effects compiles after all shaders of the first picture, for about 0.2 s. An effect in the first part of a second can wait for it, and the picture stops
  that long. `gpu.compile_rest(false)` stops this work too: call it only when the shader is ready, or the first effect in play waits.
- Sizes in points look the same on each screen. A tube has 240 lines, or fewer on a small screen, so each line has two points at least. Your own `crt_lines` is obeyed as it is.
- `gpu.motion` is 0 for a player who wants less motion: then shock, glitch and flash do not show. So none of them may be the only sign of a fact.
- A strong effect is short. A flash longer than 0.2 s hides the game, and a glitch that never rests is only noise.

### Your own palette

For pixel art, give the colors yourself: 2 to 16. Then the picture has these and no other. A `pattern` of 0.5 puts dots only where two colors meet.

```blood open
s.post.choose(mut g, [nullblood.post.PIXELS, nullblood.post.COLORS])
s.post.set_palette([nullblood.r3d.rgb(0x14101E), nullblood.r3d.rgb(0x4E4268), nullblood.r3d.rgb(0xD43A28), nullblood.r3d.rgb(0xF0A83C), nullblood.r3d.rgb(0xFFF4DC)])
```

```blood draw
p.s.screen_effects(mut g, nullblood.post.Effects { pixels: 4.0, colors: 1.0, pattern: 0.5 })
```

Take a dark, a middle and a light color for each thing that the player must see. `c.set_palette` is the same for a `Canvas`.

## In a 2D game

`Canvas` has the same effects. The places are in its world.

```blood open
let c = nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64))
c.choose_effects(mut g, [nullblood.post.SHOCK, nullblood.post.PIXELS])
```

```blood draw
p.c.shock(0.0, 20.0, 90.0, w.t.to_f32() * nullblood.DT - 2.0)                                // after `c.begin`, in world units
p.c.screen_effects(mut g, nullblood.post.Effects { pixels: 3.0, time: w.t.to_f32() * nullblood.DT })   // before `c.end`
```

A canvas that draws only a HUD over a scene has no such effects. Choose them on the scene.

## Your own

Write one function. It gets the light of a pixel and gives the new light.

```blood items
const COLD: str = r"
fn effect(in: EffectIn) -> vec3f {
    let far = smoothstep(values[0].x, values[0].y, in.depth);
    let gray = dot(in.color, vec3f(0.3, 0.6, 0.1));
    return mix(in.color, vec3f(gray) * values[1].rgb, far * values[1].w);
}
"
```

```blood open
s.post.choose(mut g, [nullblood.post.own(COLD)])
```

```blood draw
p.s.post.set_values([math.Vec4 { x: 4.0, y: 30.0, z: 0.0, w: 0.0 }, math.Vec4 { x: 0.5, y: 0.8, z: 1.4, w: 1.0 }, math.Vec4.ZERO, math.Vec4.ZERO])
p.s.screen_effects(mut g, nullblood.post.Effects {})
```

| `in` has | It is |
| --- | --- |
| `color` | The light with the glow, before the tone map. 1 is white, and a lamp can be 20 |
| `uv`, `size`, `point` | The place from 0 to 1, the size of the picture in pixels, and the pixels of one point |
| `time` | Seconds: `Effects.time`, and with 0 the time of the scene or the screen |
| `depth`, `place` | Meters along the view, and the place in the world |
| `normal`, `motion` | The direction of the surface in the world, and how far it moved since the last frame, in `uv` |

- `values[0]` to `values[3]` change in any frame, with `set_values`. With a `Canvas` it is `c.set_values`, and `in.place.xy` is the place in its world.
- `color_at(uv)`, `depth_at(uv)`, `place_at(uv)`, `normal_at(uv)` and `motion_at(uv)` read another pixel. `chance(p)`, `cloud(p)` and `clouds(p)` are noise from 0 to 1.
- Call only these functions of the engine. The shader has the code of the chosen effects only, so a call to another one works with one list and not with the next.
- One `Post` has one `own`, beside the others in the list. Put two ideas into one function.
- The glow (bloom) is made before your effect, so a light that you add has no glow.

## On a phone

Color effects are the same at all qualities. Depth, normal and motion exist at quality 2 and 3. At quality 0 and 1 `HAS_DEPTH`, `HAS_NORMAL` and
`HAS_MOTION` are `false`, and `in.depth` is `FAR`. Two ways:

- Write a simpler form: `if (!HAS_DEPTH) { ... }`. The engine does this for its own: water has no net of light on the ground, and a shock wave also bends things before it.
- Open the scene with `Scene.open(mut g, true)`. Then a phone has all three too. It costs the screen passes of the scene, so measure your game.

Blur takes 14 reads at low and medium, and 28 at high and ultra.

## Check

`tools/shaders <game>` names the file and the line of a fault in your WGSL. Look at a capture for quality 1 and for quality 2, as in `shaders.md`.
