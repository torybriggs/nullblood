# Shaders and special effects: the design and the targets

Written 2026-12-31. The public name of this system is **Tincture**. Particles are in `particles.md`.

## The design

1. **A guise is an effect that one object wears for a time.** Flash, rim, frost, wet, snow, stone, hologram, shield, dissolve: fields of one small record.
   - A scene asks for guises one time when it opens, as it does for `lamp_shadows`. A scene that does not ask has the same shaders and bytes as before.
   - Each object has the number of its guise, and the values are in one buffer of the engine. `data`, `tint` and group 2 stay with the game and the models.
   - The guise comes after `surface`, `matte` and `glow`, so a painted look can wear one too. It works on own meshes, skinned figures and imported models.
   - Dissolve needs holes in the color, the depth and the shadow. It is a second form of the shader, only for the groups that ask. Its pattern stays on the skin of a figure that moves.
2. **A surface can ask for the picture behind it.** The engine copies the solid scene one time, with smaller and softer levels, only when a visible look asks. Glass and ice use it.
3. **Heat and shock waves are a late warp of the finished picture**, so they also bend smoke and fire, which draw after the smoothing.
4. **Screen effects are fields of one record, chosen when the scene opens** as values of `nullblood.post`, as `nullblood.post.SHOCK`, and given with one call in each frame. So no other game gets a longer shader or their code. The order is fixed: warp, pixels, scene and bloom at the same
   place, colors, then the screen (CRT, grain). The HUD is not in it, if the game does not ask.
5. **One way to give values.** Each look has four `vec4` of its own, `values` in WGSL, that can change in each frame. It is the same for a surface, an own full-screen effect and a sprite.
6. **A sprite can have a look too.** One hook in the `Canvas` with the order of the calls and as few draws as possible, and the common sprite effects as fields.
7. **No shader compiles during play.** The set is known when the view opens. A value changes an effect, never a new pipeline.
8. Flash, glitch, shock wave and shake obey `gpu.motion`.

## Targets

On a MacBook M3 Max with the GPU alone, if the row says nothing else.

| | Target |
| --- | --- |
| T1 | Ten guises, one call each, on own meshes, skinned figures and imported models, at all four qualities, also on a painted `glow` look |
| T2 | 200 objects with a guise: ≤ 0.2 ms GPU more at 2560 x 1440. A game with none: 0 ms and 0 bytes |
| T3 | Copy of the scene with its soft levels: ≤ 0.4 ms at 2560 x 1440. No copy when nothing visible asks |
| T4 | Twelve screen effects as fields. An effect of color only: ≤ 0.05 ms each. All of them at phone quality, or a named simpler form |
| T5 | An own full-screen effect in 10 lines of game code or less, at all qualities |
| T6 | 10,000 sprites with one look draw as fast as without one, within 20%. Six sprite effects as fields |
| T7 | First use of each effect during play: no frame above 33 ms in WebKit |
| T8 | An error in the shader of a game names the look and the line in the code of the game |
| T9 | Three present games: the same pictures as before, the same time within the noise, and the same shader time at the first load in WebKit. Two of our games use the new calls in place of their own code |

## Steps

| Step | What |
| --- | --- |
| **Must** | Values for each look. Guises. The picture behind a surface, with rough glass and ice. Shock wave, heat, blur from a point, CRT, glitch, pixels, few colors, halftone, damage, underwater. Own full-screen effect. Sprite looks. Errors with the line. Gallery, guide, tests |
| **Next, in this order** | Adding light in a look, color table, cloth and brushed metal and thin film, depth of field and motion blur as fields, a look that changes with the place |
| **Later** | Effect on one object in the last pass, stencil and portals, lens flare, skin light, painterly, hair |

## Not a target

- A node editor. Code is the way of this engine, and agents write it. A page with controls can come later.
- An effect that needs a read of the target in the same pass: WebGPU does not have it.
