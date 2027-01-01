# Tincture, shaders and looks

Contents: which kind of look, code that works, rules for WGSL, Safari, your own pipelines, the check after a change.

A look is WGSL for the surfaces of one `Scene`. The engine adds light, shadow, fog and the tone map.
For an effect on the whole picture (shock wave, heat, tube, flash, or your own), use `screen-effects.md`.
For your WGSL on a 2D sprite, read `sprite-guises.md`.

## Which kind

| Write | Use it for | Cost |
| --- | --- | --- |
| `fn surface(in: SurfaceIn, s: ptr<function, Surface>)` | A material with your pattern, color or picture. It has the full light | Most |
| `fn matte(in: SurfaceIn, s: ptr<function, Surface>)` | Grass, leaves, far hills. Light from the vertices, no gloss | Less |
| `fn glow(in: SurfaceIn) -> vec4f` | Clouds, flames, dust, beams, signs, and painted looks that make all their light themselves. It gives light and alpha, and takes no light | Least |

```blood items
const WATER: str = r"
fn surface(in: SurfaceIn, s: ptr<function, Surface>) {
    let wave = soft_fbm(in.world.xz * 0.6 + frame.time.x * vec2f(0.12, 0.05), 3);
    (*s).color = mix(vec3f(0.01, 0.05, 0.08), frame.params[0].rgb, wave * wave);
    (*s).rough = 0.12;
    (*s).normal = normalize((*s).normal + vec3f(dpdx(wave), 0.0, dpdy(wave)) * 2.0);
}
"
const PUFF: str = r"
fn glow(in: SurfaceIn) -> vec4f {
    let far = length(in.uv) * 2.0;             // the uv of a plane is in meters from its center
    if (far > 1.0) { return vec4f(0); }
    return vec4f(vec3f(1.6, 1.1, 0.6), (1.0 - far) * (1.0 - far) * in.data.y);
}
"
```

```blood open
s.params[0] = math.Vec4 { x: 0.1, y: 0.5, z: 0.5, w: 0.0 }        // `frame.params[0]`: change it in any frame
let water = s.look(mut g, WATER)
let puff = s.look(mut g, PUFF, true)                              // true: glass, for each look with alpha
let sheet = s.mesh(nullblood.r3d.plane(20.0, 20.0))
let _ = s.place(sheet, nullblood.r3d.Instance {}, water)
let _ = s.group(s.mesh(nullblood.r3d.plane(1.0, 1.0)), [], puff, false)
```

`in` has `world`, `normal`, `view`, `distance`, `object`, `uv`, `data` (`Instance.data`), `pixel` and the changes to the next pixel
(`uv_dx`, `world_dx`). `surface` starts with the values of the material and changes them: `color`, `metal`, `rough`, `normal`, `glow`,
`occlusion`, `coat`, `alpha`, `mirror`, `air` (your own air in place of the fog: its light, and the part that it hides). All types: `WGSL_SURFACE` in `engine/r3d/pass_scene.blood`. `Scene.time` is `frame.time.x`.

A look has four values of its own, `values[0]` to `values[3]`. Call `set_values` one time in `open` for each look that reads them, and then in any frame. Two looks with the same code keep their own values, and share one shader:

```blood open
let pool = "fn surface(in: SurfaceIn, s: ptr<function, Surface>) { (*s).color = values[0].rgb; (*s).rough = values[1].x; }"
let (lake, swamp) = (s.look(mut g, pool), s.look(mut g, pool))
s.set_values(lake, [math.Vec4.new(0.02, 0.10, 0.16, 1.0), math.Vec4.splat(0.1), math.Vec4.ZERO, math.Vec4.ZERO])
s.set_values(swamp, [math.Vec4.new(0.06, 0.08, 0.02, 1.0), math.Vec4.splat(0.5), math.Vec4.ZERO, math.Vec4.ZERO])
```

For a hit flash, frost, a shield or a dissolve, write no shader: [guises.md](guises.md).

`surface` and `matte` can also read the shadow of the sun: 0 is shadow, 1 is light. Use it for a light of your own, for example in steps:

```blood items
const STEPS: str = r"
fn surface(in: SurfaceIn, s: ptr<function, Surface>) {
    let depth = dot(in.world - frame.eye.xyz, frame.ahead.xyz);           // meters along the view, not `in.distance`
    let sun = sun_shadow(in.world, in.normal, depth, in.pixel) * max(dot(in.normal, frame.sun.xyz), 0.0);
    (*s).glow = (*s).color * select(0.25, 1.0, sun > 0.3);
    (*s).color = vec3f(0); (*s).metal = 1.0; (*s).occlusion = 0.0;        // no light of the engine: only `glow` stays
}
"
```

The engine reads the shadow again for its own light, so this costs one more read. With `Scene.open_plain` and `plain` (only diffuse light),
`surface` and `matte` have no `sun_shadow`, and the shader does not compile.

A painted look that uses none of the engine's light is better as `glow`: the vertices then compute no light that nobody sees. Without `true` for glass
it is solid like any other look: it writes depth, throws a shadow, and can have bones, `bend`, and a line or holes (`cut`). `in.color` is the color of the material times
the tint of the instance.

```blood items
const PAINTED: str = r"
fn glow(in: SurfaceIn) -> vec4f {
    let depth = dot(in.world - frame.eye.xyz, frame.ahead.xyz);
    let sun = sun_shadow(in.world, in.normal, depth, in.pixel) * step(0.1, dot(in.normal, frame.sun.xyz));
    return vec4f(in.color * mix(vec3f(0.25, 0.3, 0.45), vec3f(1.1, 1.0, 0.9), sun), 1.0);
}
"
```

- Take `matte` when you want the light of the sun, the lamps and the sky on your color. Take `glow` when you would set `color` to zero and give only `glow`.
- `sun_shadow` and `lamp_shadow(k, world, normal, pixel)` have a hard edge here, as in `matte`. For a soft one, read more places around the point.
  With `plain` they always give 1. Their names belong to the engine: do not write a function with one of them, or with `sun_lookup`, `sun_span`, `sun_point` or `sun_filter`.
- A `glow` look with `sun_shadow`, `lamp_shadow` or `sun_map` in its code gets a larger shader than clouds and sparks (a `//` comment does not count). So do not put a
  common block of light code into a look that does not use it.
- Measured with one painted garden of 1.04 million triangles (M3 Max, 1902x1074, medium): the frame took 4.9 % less time in WebKit and 7.1 % less in Chrome with
  `glow` than with `matte`. The gain grows with the number of points. It is not measured on a phone.

## Leaves, flags and holes

Four more functions change the form of a look with `surface`, `matte` or `glow`. The shadows have the same form.

| Write | It gives |
| --- | --- |
| `fn bend(in: BendIn) -> vec3f` | The new world place of a vertex. `in` has `world`, `root` (the place of the instance), `object` in meters, `normal`, `uv`, `edge`, `seed` (0 to 1), `data`, `material` and `time` |
| `fn cut(in: CutIn) -> f32` | Holes: below 0.5 is a hole. `in` has `object`, `uv`, `uv_dx`, `uv_dy`, `edge`, `seed`, `data` and `material` |
| `fn open(in: CutIn) -> f32` | 0 to 1: how much of it the camera looks through, in a soft pattern. Its shadow stays whole. For a large thing between the camera and the hero |
| `fn through() -> f32` | The part of the light from behind that comes through a leaf, 0 to 1 |

```blood items
const LEAF: str = r"
fn bend(in: BendIn) -> vec3f {
    let high = in.world.y - in.root.y;
    return in.world + vec3f(sin(in.time * 2.0 + in.seed * 6.3) * 0.1 * high, 0.0, 0.0);
}
fn cut(in: CutIn) -> f32 { return 1.0 - length(in.uv); }        // a round leaf with a radius of 0.5
fn through() -> f32 { return 0.6; }
fn surface(in: SurfaceIn, s: ptr<function, Surface>) { (*s).color *= 0.7 + 0.3 * in.uv.y; }
"
```

```blood open
let leaf = s.leaf_look(mut g, LEAF, 0.2)
let _ = s.place(s.mesh(nullblood.r3d.plane(1.0, 1.0)), nullblood.r3d.Instance { turn: math.Quat.from_rotation_x(1.57) }, leaf)
```

- `leaf_look(mut g, code, reach, two_sided, glass)`: `reach` is the most that `bend` moves a vertex, in meters of the mesh. If it is too
  small, a thing disappears at the edge of the picture.
- It draws both sides, and the back has its normal to the camera. For a closed mesh give `false`: `s.leaf_look(mut g, code, 0.2, false)`.
- `bend` does not turn the normal. For a flag, take it from the picture in `surface`: `cross(in.world_dx, in.world_dy)`.
- Use `in.time` in `bend`, not `frame.time.x`: TAA also asks for the place in the last frame. `params` in `bend` must change slowly.
- `cut` must change slowly from pixel to pixel, as a distance does. A step from 0 to 1 has hard edges at quality 0 and 1.
- These functions can read `frame`, `materials` and group 2. They cannot read the noise textures or the shadow.
- Glass cannot have `cut`: use its alpha.
- A look with one of them gets its own shader. With `bend`, `cut` or `open` it also draws in its own shadow pipeline. Many looks with one set of functions share a shader.

For herds, land or other geometry that is not in the scene, use `own_look` and `draw_own` (`tools/api own_look`, `games/aurochs/grass.blood`).

A glass look can read the scene behind it, to bend or soften it: `glass.md`.

## Draw after glass

For fire, smoke, sparks, rain, pictures and words use `effects.md`: it needs no shader. For a shader of your own there are two places:

- `draw_with` has the layers of the game, before the smoothing over time (TAA, quality 2 and 3). It is right for large slow things. The smoothing keeps
  90% of the old picture, so rain and sparks almost go away there.
- `Moment.Over` in `draw_extra` comes after the smoothing. Set `s.over = true`, make the pipeline with `own_look(.., over: true)` and use
  `frame.clean` for the place. At quality 2 and 3 it has no depth test: compare with the depth in the shader.

In both, groups 0 and 1 have the world and the light. For soft edges set `s.soft = true` and read `s.depth_copy(mut g)`: the depth of the solid things,
at quality 2 and 3.

## Rules for WGSL

- **Use baked noise in each pixel shader:** `soft_noise(p)`, `soft_fbm(p, octaves)`, `cloud_fbm(p, octaves)` read one texture. `value_noise` and
  `fbm` calculate up to 30 layers for each pixel of a sky. The baked patterns repeat after 64, 32 and 8 units.
- **Select with `if`, not with `switch`.** Metal made slow code from a `switch` for each pixel: 1.25 ms became 0.28 ms in Gilt.
- Return early where nothing shows, as in `PUFF`.
- WGSL has reserved words that look like good names: `move`, `target`, `active`, `final`, `ref`, `mod`. The error names the line.
- Two looks can have a helper with the same name only if its code is the same.
- A constant is the number in the text. For a value that changes, use `params` or `data`, not a new look.
- A texture read inside an `if` needs `textureSampleGrad` or `textureSampleLevel`.

## Safari

Safari on the phone and on the Mac is not like Chrome here. Measured on one M3 Max; `docs/research/performance.md` has the method:

- It runs the pixel shader for each sample. 4 samples cost almost 4 times 1 sample in a simple test, and 10 times in Slumberfell: 40 ms and 4 ms. So a `Scene` that asks for
  4 samples gets 1 there, and a filter for its edges. `gpu.caps.sample_shading` is true. Your own pipelines take their count from `Scene.samples`.
- A pixel pays for the longest look in its shader, also when that look does not run. `s.split = true` gives each look its own shader: 3.26 ms
  became 2.11 ms in Afterglow. Set it before the first look, and add all looks before the first `draw`. It makes the first load longer.
  Limits: a dense mesh does not work with two split looks, and a look that comes after the first `draw` makes the joint shaders again.
- It compiles slowly: each different shader costs load time at the first visit (`performance.md`, "The first load").
- It compiles each type of texture again in each stage. The first `texture_2d` in a vertex or pixel shader costs about 80 ms, and five more cost
  nothing. A `texture_2d_array`, `texture_3d`, `texture_cube` or depth image is a new type and costs again. A long shader with no texture takes 10 ms.
  So give one stage few types. A layout costs too: do not show a stage a type that it does not read. Measured on a Mac only:
  `docs/research/performance.md`, "Safari compiles each type of texture".

`Scene.open_plain` draws one pass: no TAA, no contact shadow, no reflections. It is the fast way for a style that does not need them.

## Your own pipelines

`nullblood.gfx` is WebGPU with the same field names: buffers, textures, compute, render passes. Examples from small to large: `games/labgfx/view.blood`
(compute, indirect draw, MSAA, mips), `games/smelt/picture.blood` (a cell world as a texture), `games/myriad/picture.blood`. Make all pipelines in `open`,
and make size-dependent textures and passes again in `resize`. `Gpu.stage` writes to a buffer with no copy in JavaScript.
`Bind.buffer(binding, buffer, offset, size)` needs the size in bytes: `nullblood.gfx.Bind.buffer(0, list, 0, count.to_u64() * 16)`.

## After each shader change

Only a browser compiles WGSL. The levels have different shaders, and these commands check 1 and 2 only. A capture shows a fault of the code at once, but a wrong picture only if the look is visible:

```sh
tools/shot <game> --shots 60 --device phone --out .build/phone.png            # quality 1
tools/shot <game> --built --shots 60 --device desktop --out .build/desktop.png    # quality 2
```

`tools/shaders <game>` compiles all shaders of a built game at quality 1 and 2 in some seconds, with no picture. `tools/merge` runs it for each
game, so a shader that does not compile does not come to `main`. It does not see a wrong picture, or a fault of Safari only.

Take the tick at which the look is visible. The work is done when both runs end with code 0 and both pictures show the look.
