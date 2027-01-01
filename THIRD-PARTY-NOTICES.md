# Third-party notices

Nullblood is released under the [MIT License](LICENSE). Some files come from other people or build on their work. This page lists them with their license and source. If something is missing or wrong, please open an issue.

The links go to files in the [repository](https://github.com/torybriggs/nullblood). The web copy and the desktop programs carry this page with the license files for what they contain.

## At a glance

| Where | What | License |
| --- | --- | --- |
| `skills/second-nature/guide.md` | Second Nature, a guide to game feel | MIT |
| `engine/box2d` | Port of parts of planck.js and Box2D | MIT |
| `engine/post/grade.blood` | AgX tone mapping | MIT, Apache-2.0 |
| `engine/draw/fill.blood`, `engine/r2d/shader.blood` | Star and polygon distance functions | MIT |
| Several shaders | Hash without Sine | MIT |
| `engine/audio/dsp.blood`, `engine/audio/reverb.blood` | Parts of Blood's audio package | MIT |
| `bench/box2d/trig.mjs` | Blood's sine, cosine and arctangent | MIT |
| `engine/audio/band.m4a` | Instrument samples | CC0-1.0 |
| `site/fonts`, `games/labrain/assets/cormorant.woff2` | Fonts | OFL-1.1 |
| `games/labmodel/assets`, `games/labguise/assets`, `games/labtincture/assets` | A fox and a robot | CC0-1.0, CC-BY-4.0 |
| `games/slumberfell/assets`, `games/heartstitch/assets`, `games/labrain/assets` | Sound recordings | CC0-1.0, public domain |
| `games/slumberfell/assets`, `games/labland/assets` | A photographed rock texture | CC0-1.0 |
| `native` builds | SDL, wgpu-native, the Blood runtime | Zlib, MIT |

Some pictures were made with an image model. They are listed [below](#pictures-made-with-an-image-model).

## Code

### Second Nature, in `skills/second-nature/guide.md`

- Copyright (c) 2026 Sunil Pai
- License: MIT. Full text: [skills/second-nature/LICENSE](skills/second-nature/LICENSE)
- Source: https://github.com/threepointone/second-nature

### planck.js and Box2D, in `engine/box2d`

- Copyright (c) Erin Catto, Ali Shakiba
- License: MIT, [text below](#mit-license)
- Source: https://github.com/piqnt/planck.js, version 1.5.1

### AgX tone mapping, in `engine/post/grade.blood`

The color matrices and the contrast curve in the function `agx` come from three.js, which adapted them from Filament.

- three.js: Copyright © 2010-2026 three.js authors. License: MIT, [text below](#mit-license). Source: https://github.com/mrdoob/three.js
- Filament: Copyright (C) 2021 The Android Open Source Project. License: Apache-2.0. Full text: [LICENSE-Apache-2.0.txt](engine/post/LICENSE-Apache-2.0.txt), which sits next to this page in the web copy and the desktop programs. Source: https://github.com/google/filament, `filament/src/ToneMapper.cpp`

We rewrote the function in WGSL and combined its first two matrices. Filament credits Blender's AgX (https://github.com/EaryChow/AgX_LUT_Gen) for the matrices and https://iolite-engine.com/blog_posts/minimal_agx_implementation for the curve.

### Distance functions, in `engine/draw/fill.blood` and `engine/r2d/shader.blood`

- Author: Inigo Quilez
- License: MIT, [text below](#mit-license), as stated on https://iquilezles.org/articles/
- Source: `sdStar` and `sdPolygon` on https://iquilezles.org/articles/distfunctions2d/

### Hash without Sine

- Copyright (c) 2014 David Hoskins
- License: MIT, [text below](#mit-license)
- Source: https://www.shadertoy.com/view/4djSRW

We translated it to WGSL. It is the function `hash21` in `engine/r3d/wgsl.blood`, `lumps` and `seed_near` in `engine/r3d/guise.blood`, and `hash` in `engine/fx/cells.blood`, `games/head/light.blood`, `games/labpost/lake.blood` and, with other numbers, `games/claim/metal.blood`.

### Blood's audio package, in `engine/audio`

- Copyright (c) 2026 Anomaly
- License: MIT, [text below](#mit-license)
- Source: `pkg/audio` in https://github.com/anomalyco/blood

The polynomials, the state-variable filter and `poly_blep` in `dsp.blood`, and the line lengths, taps and output vectors in `reverb.blood`, come from there.

### Blood's trigonometry, in `bench/box2d/trig.mjs`

- Copyright (c) 2026 Anomaly
- License: MIT, [text below](#mit-license)
- Source: `std/math/trig.blood` and `std/math/atan.blood` in https://github.com/anomalyco/blood, version 0.0.26

We translated `sin`, `cos` and `atan2` to JavaScript.

### In the Mac and Linux programs

The programs that `native/build` makes contain SDL, wgpu-native and the Blood runtime. Their licenses are in [native/LICENSES.txt](native/LICENSES.txt), and each program carries a copy. The browser builds also contain the Blood runtime and its `math` package: Copyright (c) 2026 Anomaly, MIT.

## Fonts

All three are under the SIL Open Font License 1.1. The files contain only the letters we need.

| Font | Copyright and license |
| --- | --- |
| Anybody, Instrument Sans | [site/fonts/OFL.txt](site/fonts/OFL.txt) |
| Cormorant Garamond Italic | [games/labrain/assets/cormorant-OFL.txt](games/labrain/assets/cormorant-OFL.txt) |

## Models

[games/labmodel/assets/LICENSE.md](games/labmodel/assets/LICENSE.md) has the links. `games/labguise/assets` has the same fox.

- `fox.glb`: model by PixelMannen (CC0-1.0), rigging and animation by tomkranis (CC-BY-4.0), glTF conversion by AsoboStudio and scurest (CC-BY-4.0). Unchanged.
- `robot.glb`, also in `games/labtincture/assets`: model and animation by Tomás Laulhé (CC0-1.0), changes by Don McCurdy. Unchanged.

## Sound

| Files | Source | License |
| --- | --- | --- |
| `band.m4a` in `engine/audio` | VSCO 2 Community Edition, Versilian Studios: https://github.com/sgossner/VSCO-2-CE | CC0-1.0 |
| `cuts.m4a` in Slumberfell and Heartstitch | Packs from OpenGameArt by artisticdude, Corsica_S, Fantozzi, Kenney, qubodup, rubberduck, StarNinjas, themightyglider and TinyWorlds | CC0-1.0 |
| `wind.m4a`, `trees.m4a`, `stream.m4a` in Slumberfell and Heartstitch | National Park Service, recorded by Jacob Job in Rocky Mountain National Park | Public domain |
| `rain.m4a` in `games/labrain` | "Light Rain, Distant Thunder, July 5th 2016" by kvgarlic | CC0-1.0 |

The address of every pack and recording is in the license file next to it: [Slumberfell](games/slumberfell/assets/LICENSE.md), [Heartstitch](games/heartstitch/assets/LICENSE.md), [labrain](games/labrain/assets/LICENSE.md). We read the license on each page on 2026-12-28.

## Pictures

`cliff.webp` and `cliff-512.webp` in `games/slumberfell/assets` come from Rock Face 03 on Poly Haven (https://polyhaven.com/a/rock_face_03), CC0-1.0. Photography by Dario Barresi, processing by Rico Cilliers. `rock.webp` in `games/labland/assets` is made from the same texture.

### Pictures made with an image model

A generative image model made these pictures, or the pictures they were cut from, for this project:

- `docs/showcase/maps/*.jpg` and `*.png`, and `docs/showcase/plates/*.jpg`
- `games/slumberfell/assets`: `bark`, `fern`, `ivy`, `leaves`, `reeds`, `shore`, `skin` and `soil`, each as `.webp` and `-512.webp`
- `games/heartstitch/assets`: `roots.webp`, `bone.webp`, `tissue.webp` and `far-*.webp`

The law on copyright in such pictures is unsettled and differs from country to country. We claim no more right in them than the law gives us. Whatever rights we do have, we license to you under the MIT License like the rest of the project.

## MIT License

This text applies to the parts above that point here, each with the copyright line given in its entry.

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
