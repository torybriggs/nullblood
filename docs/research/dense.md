# Dense meshes: numbers

Code: `engine/r3d/dense.blood` (GPU), `dense_build.blood` (tree), `pyramid.blood` (depth pyramid). Use: `docs/r3d.md`.

## What the numbers mean

- The hall (`games/labhall`) has **one** statue mesh of 496,136 triangles, used 4,096 times. This gives 2,032 million source
  triangles. There is no second statue mesh. The arches, plinths and floor are usual meshes, about 3.7 million triangles.
- The tree of the statue has 7,759 clusters in 13 levels, and 992,146 triangles in all levels together. This takes 12.2 MB,
  and the vertices take 6.9 MB.
- The buffers of the selection have a fixed size: 9 MB for each scene with a dense mesh.
- "Our older LOD" is `Scene.mesh_levels` of this engine with four statues of 440, 150, 64 and 30 cells. It is not another
  engine. Its best level is the same mesh, and it stays the best level to a radius of 60 pixels, so it draws very many triangles.
- We did not measure another engine with this scene.

## GPU time

Apple M3 Max, alone on the GPU, median of 24 frames. `gpu` is from the start of the first pass to the end of the last pass.
`phone-large` is the screen of the phone on the Mac. **It is not a time of the phone.**

| View | Path | Limit | Camera triangles | Shadow triangles | GPU ms |
| --- | --- | --- | --- | --- | --- |
| Wide, 2560 x 1440, quality 2 | clusters | 0.5 px | 1,012,920 | 338,760 | 5.40 |
| Wide | clusters | 1 px | 464,658 | 332,160 | 4.83 |
| Wide | our older LOD | - | not counted | not counted | 87.64 |
| Statue at 2 m | clusters | 0.5 px | 975,240 | 412,584 | 5.57 |
| Face at 14 cm | clusters | 0.5 px | 503,030 | 403,560 | 4.44 |
| Wide, `phone-large`, quality 1 | clusters | 1 px | 261,106 | 174,480 | 0.96 |
| Wide, `phone-large` | our older LOD | - | not counted | not counted | 16.02 |
| Statue at 2 m, `phone-large` | clusters | 1 px | 207,008 | 282,600 | 1.65 |

The rows are from the build before the repairs of the review and the light probes. The merged build, `82bbd63`, gave: wide 5.35 ms,
statue at 2 m 5.28 ms (973,112 camera and 415,440 shadow triangles), statue on `phone-large` 1.01 ms (211,816 and 284,040).
The other rows did not run again.

The row of the older LOD is from a build with a statue of 485,714 triangles. The difference is a repair of holes in the statue.
All source triangles of 4,096 statues without a choice of detail did not run: this is 2,032 million triangles for each view.

- The selection itself (`dense objects`, `dense clusters`, pyramid, `dense late`) is 0.26 ms at 1440p, and 0.09 ms on `phone-large`.
- Occlusion helps where things stand in front of others. Stones (`games/labdense`, 368 million source triangles), 1440p, 1 px:
  900,866 triangles and 3.71 ms with it, 1,635,234 triangles and 4.18 ms without it.
- Each statue needs at least one cluster of 116 triangles in each shadow map. In a near view the shadows can therefore have
  more triangles than the camera.

## Holes

- Native tests prove that the levels fit with no open edge for 7 limits and 3 eyes, also with hard edges.
- `bench/dense-holes.mjs` compares each frame with and without occlusion. Stones, camera turns of 9 degrees in each frame,
  jumps and cuts: 0 different frames of 60. Hall, flight, no smoothing over time: 5 different frames of 180, with 5 to 30 pixels
  and at most 32 of 255.
- **Known fault of the picture, cause not proved.** The occlusion does not make these differences: two runs with equal settings also differ in
  1 or 2 of 48 frames (7 to 13 pixels over the full picture, at most 18 of 255), with occlusion on and with occlusion off.
  A reversed order of the cluster list changed nothing in 16 frames. With no dense
  mesh in the scene (`path=1`, one statue of the older LOD), equal runs also differ: 5 and 4 of 70 frames, 1 to 17 pixels, at most
  37 of 255. So the dense meshes are not necessary for this fault. The stones do not show it. Look at the passes that only the hall uses.
- Test of the test: a build whose `late` pass keeps nothing fails in 38 of 44 frames.

## Weak points

- The level can change with a small step of the light on the surface. The limit counts the shape and not the normals.
- The hall needs 4.0 s to its first frame in Safari on the Mac, and 2.4 s of it makes the statue and its tree. The time on the
  phone is not measured.
- Close a mesh before you use it. An open sheet with its back to the sun has no shadow.
- No scene and no test has a mirrored object. That repair, and the other repairs after the review, had no second review.
- Vertices at a hard edge do not move, so a mesh with many hard edges keeps many triangles.
- A dense mesh cannot bend, and all dense groups use looks with one `layout`.
- A software rasterizer is not here. Triangles of about one pixel are therefore the lower limit of a useful size.
