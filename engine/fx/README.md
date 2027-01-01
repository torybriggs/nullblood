# Effects

`Effects` (`effects.blood`) is for 3D scenes: ready effects, rain and snow, trails, pictures and words. The page is `skills/nullblood/references/effects.md`.

| File | Has |
| --- | --- |
| `effects.blood` | The frame, sprites, words, the draw part |
| `ready.blood` | One call for each ready effect, and the recipes |
| `puff.blood` | How a small thing looks and where it starts |
| `calls.blood` | The calls of `flow` and `burst`, with no scene and no GPU. 2D uses it too |
| `motion.blood` | The formula of a thing, in Blood and in WGSL |
| `order.blood` | The list on the GPU: the place of each thing, and the sort |
| `state.blood` | The things that keep their place from step to step: noise, whirl, pulls, hits and children |
| `form.blood`, `form_proof.blood` | A place for each thing, and the pull to it. `labgfx` asks if each thing comes to its place |
| `proof.blood` | `labgfx` asks: does the GPU give what the formula in Blood gives, in the correct order? Do two equal runs of things with state give equal bits? |
| `trail.blood`, `fall.blood` | Ribbons. Rain, snow and leaves |
| `flat.blood`, `flat_ready.blood`, `flat_shader.blood` | The same things in a 2D `Canvas` |
| `chips.blood` | Solid chips of stone, wood and glass: a ray against a few planes in the pixel shader |
| `plates.blood` | Thin plates that mirror the sky and the lamps |
| `quads.blood`, `cells.blood` | The list of quads with its shader, and the baked pictures |

# Particle layers

The older parts below are for up to a million equal things, and for games with their own passes.

Use `nullblood.fx`. Both paths write position XYZ, radius and linear RGBA. Each record has eight f32 values.

- For bursts, create `Particles.new(capacity,seed)`. Call `burst(emitter,n)` or `emit(mut emitter,dt)`, then `step(forces,dt)`. Supply a vertex buffer with COPY_DST and 32 bytes per slot. Call `upload(curve,mut gpu,buffer)` to get the live count.
- For continuous flow, create `Cloud.new(mut gpu,count,seed)`. Call `step(mut gpu,emitter,forces,curve,dt)`. Draw `cloud.instances` with `cloud.count`. The cloud recycles each slot at the end of its life. It ignores the emission rate. A million slots use 64 MB plus uniforms. Call `close(mut gpu)` to release the buffers.
- Create `Layer.new(mut gpu,.Additive,false)` for soft light, or use `.Lit` for shaded spheres. The third argument enables reversed depth testing against depth32float. Match the pass sample count with the optional fourth argument. Lit particles use alpha blending in buffer order.
- Before the passes, call `layer.flat(mut gpu,x,y,half_width,half_height,angle)` for XY, or `layer.prepare(mut gpu,projection.mul(view),projection.x_axis.x,projection.y_axis.y,light)` for 3D. Light points towards the source in view space. Call `layer.draw(mut gpu,buffer,count)` inside the rgba16float pass, before post processing.

## Measured on M3 Max

Run `bench/kernels/fx`. It takes the GPU lock and runs Chrome 159. At 1920 × 1080, radius 2 at the centre plane, 100 timed frames after 28 warm-up frames. GPU ms from the first pass start to the last end. No post processing.

| Step and draw | 100k p50 / p99 | 1M p50 / p99 |
|---|---:|---:|
| XY additive | 0.472 / 0.645 | 2.883 / 2.935 |
| 3D lit with depth | 0.958 / 1.085 | 3.109 / 3.197 |

Compute alone took **0.225 ms** at 1M (GPU median). The median wall time per step was 0.122 ms in five batches of 200 dependent steps. Waiting after every step took 0.650 ms. Batches share the synchronization cost. Logical buffer bytes do not measure traffic to main memory. We did not measure cache traffic or clock frequency. Full readback checked one million records before and after the batches. The draw test counted 1.71M and 1.85M lit pixels. No phone time.
