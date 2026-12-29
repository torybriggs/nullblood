# Vesper

Watch the lamps move across the gold floor. Go left from the first view to see the ocean. Tap the center or press Space to switch the selected effect. Tap the sides or press Left and Right to change the selection. The dots show your place.

The figures below each name are GPU times from Chrome on M3 Max at 2560×1440. They are reference values. They do not measure the device that shows the page. The timer assigns overlap to the earlier pass. Do not add the figures.

The gallery requests the 3D prepass for all screen effects. At low it renders one pixel per CSS pixel. At medium it uses 1.25. The upscale study compares 67% of canvas size with native size. On these levels bloom starts off. Tap the bloom control to try the quarter-size pass while selected. Other games can use the normal medium 4× MSAA path. On desktop screens above 2800 pixels wide the gallery normally caps the scene at 2560 pixels wide.

The temple sets its scale before it makes the prepass. Low and medium keep their normal shadow maps and detail sizes. The lens, exposure meter and bounce pass each load on first use. The coast loads only when you first go there.

## Reproduce a frame

Build with `tools/build labpost`. Run `tools/play labpost --built --script '48 idle; 1 tap .5,.8; 24 idle; 1 right; 24 idle' --shots 48,72,98 --sheet .build/vesper.png`. The middle tap removes the reflected lamps.

| Seed | Scene | Keys |
|---|---|---|
| 1 | Vesper with controls | Left, Right and Space |
| 2 | Temple at high quality without labels | R reflections, S sun shafts, F height fog, I lit fog, H bounce, D focus, M motion, K fast pan, E exposure, B bloom, A AO, J TAA, L/U/P 50/67/77% |
| 3 | Grid of 100,000 cubes | C direct draws, V count |
| 4 | Lake and moving gate | A AO, J TAA, B bloom, Q quarter bloom, Space cut, G grade, T tone curve, N grain |
| 5 | Coast at sunset | O clouds, W water |

Use the [test instructions](../../engine/post/README.md) for each GPU pass. All tests need a hardware WebGPU adapter. The lake and temple scripts use a fixed frame so the camera does not move between the two images.

Run `tools/gpu --share node games/labpost/tour.mjs` to test all twelve controls, both views and resize at the desktop and phone screen sizes.

In Chrome at the size of a large phone on its side, I counted buffers and textures with the [bench meter](../../site/bench/memory.js). The canvas was 1902 × 1074. The totals below exclude the canvas and Wasm. They show allocations through tick 60, before the first lens effect or the coast. They do not measure Safari process memory.

| Profile | Live MiB | Peak MiB |
|---|---:|---:|
| Medium with the old high settings | 205.4 | 356.6 |
| Medium | 109.5 | 119.6 |
| Low | 85.4 | 92.2 |

The first use of focus adds 15.6 MiB for a scratch image. At medium the detail maps use 13.3 MiB and the shadow texture uses 12 MiB.
